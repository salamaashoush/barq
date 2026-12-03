/**
 * Sequential workspace test runner for CI.
 *
 * Replaces `bun run --sequential --filter '*' test`, which prefixes every line
 * with `<pkg>:test | ` and breaks GitHub Actions' `::group::`/`::endgroup::`
 * parsing (leaving hundreds of literal `::endgroup::` lines in the log) while
 * aborting on the first failing package.
 *
 * Here each package runs with `GITHUB_ACTIONS=""` so `bun test` outputs clean
 * plain-text results; this script wraps each package in a proper top-level
 * GitHub Actions group, keeps running so every failure is reported in one pass,
 * and writes a concise summary table to `$GITHUB_STEP_SUMMARY`.
 */

import { appendFileSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

interface PackageManifest {
  readonly name?: string;
  readonly scripts?: Readonly<Record<string, string>>;
}

interface PackageTarget {
  readonly name: string;
  readonly dir: string;
}

interface RunResult {
  readonly name: string;
  readonly ok: boolean;
  readonly exitCode: number;
  readonly durationMs: number;
  readonly summary: string;
}

const ROOT = resolve(import.meta.dir, "../..");
const PACKAGES_DIR = join(ROOT, "packages");
const IS_GITHUB_ACTIONS = process.env.GITHUB_ACTIONS === "true";

function discoverPackages(): PackageTarget[] {
  const entries = readdirSync(PACKAGES_DIR, { withFileTypes: true });
  const targets: PackageTarget[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = join(PACKAGES_DIR, entry.name);
    const manifestPath = join(dir, "package.json");
    let manifest: PackageManifest;
    try {
      manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as PackageManifest;
    } catch {
      continue;
    }
    if (manifest.scripts?.test === undefined) continue;
    targets.push({
      name: manifest.name ?? entry.name,
      dir,
    });
  }
  return targets.toSorted((a, b) => a.name.localeCompare(b.name));
}

function summarizeOutput(output: string): string {
  const lines = output.split(/\r?\n/);
  let pass = 0;
  let fail = 0;
  let sawCounts = false;
  for (const line of lines) {
    const passMatch = /^\s*(\d+)\s+pass\b/.exec(line);
    if (passMatch !== null) {
      pass += Number(passMatch[1]);
      sawCounts = true;
    }
    const failMatch = /^\s*(\d+)\s+fail\b/.exec(line);
    if (failMatch !== null) {
      fail += Number(failMatch[1]);
      sawCounts = true;
    }
  }
  if (!sawCounts) return "";
  return fail > 0 ? `${String(pass)} pass, ${String(fail)} fail` : `${String(pass)} pass`;
}

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

const MAX_LOG_CHARS = 128 * 1024;

/** Prevent runaway DOM dumps (e.g. happy-dom element graphs) from bloating CI logs. */
function truncateOutput(text: string): string {
  if (text.length <= MAX_LOG_CHARS) return text;
  const half = Math.floor(MAX_LOG_CHARS / 2);
  const omitted = text.length - MAX_LOG_CHARS;
  return `${text.slice(0, half)}\n\n... [truncated ${String(omitted)} characters] ...\n\n${text.slice(-half)}`;
}

async function runPackage(target: PackageTarget): Promise<RunResult> {
  const started = performance.now();
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) env[key] = value;
  }
  // Prevent `bun test` from emitting nested `::group::`/`::endgroup::` commands.
  delete env.GITHUB_ACTIONS;

  const proc = Bun.spawn(["bun", "run", "test"], {
    cwd: target.dir,
    stdout: "pipe",
    stderr: "pipe",
    env,
  });

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  const durationMs = performance.now() - started;
  const combined = [stdout, stderr].filter((part) => part.trim() !== "").join("\n");
  const ok = exitCode === 0;
  const summary = summarizeOutput(combined);
  const label = `${ok ? "PASS" : "FAIL"} ${target.name}${summary === "" ? "" : ` (${summary})`} [${formatSeconds(durationMs)}]`;

  const output = truncateOutput(combined);
  if (IS_GITHUB_ACTIONS) {
    if (ok) {
      console.log(`::group::${label}`);
      if (output !== "") console.log(output);
      console.log("::endgroup::");
    } else {
      console.log(`::error title=${target.name} tests failed::${label}`);
      console.log(`\n=== ${label} ===`);
      if (output !== "") console.log(output);
      console.log(`=== END ${target.name} ===\n`);
    }
  } else {
    console.log(label);
    if (!ok && output !== "") console.log(output);
  }

  return { name: target.name, ok, exitCode, durationMs, summary };
}

function writeStepSummary(results: readonly RunResult[]): void {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath === undefined || summaryPath === "") return;
  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  const rows = results.map(
    (r) =>
      `| \`${r.name}\` | ${r.ok ? "PASS" : "**FAIL**"} | ${r.summary === "" ? "-" : r.summary} | ${formatSeconds(r.durationMs)} |`,
  );
  const markdown = [
    `## Workspace Test Results (${String(passed)}/${String(results.length)} passed${failed > 0 ? `, ${String(failed)} failed` : ""})`,
    "",
    "| Package | Status | Counts | Duration |",
    "| :--- | :---: | :--- | ---: |",
    ...rows,
    "",
  ].join("\n");
  appendFileSync(summaryPath, markdown);
}

const targets = discoverPackages();
const results: RunResult[] = [];
for (const target of targets) {
  results.push(await runPackage(target));
}

const failed = results.filter((r) => !r.ok);
const totalMs = results.reduce((sum, r) => sum + r.durationMs, 0);
console.log(
  `\nSummary: ${String(results.length - failed.length)}/${String(results.length)} packages passed in ${formatSeconds(totalMs)}.`,
);
if (failed.length > 0) {
  console.log(`Failed packages: ${failed.map((r) => r.name).join(", ")}`);
}
writeStepSummary(results);

if (failed.length > 0) {
  process.exit(1);
}

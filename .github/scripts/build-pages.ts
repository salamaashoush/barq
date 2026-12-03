import { cp, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "../..");
const OUT_DIR = resolve(ROOT, process.env.PAGES_OUT_DIR ?? "dist-pages");

function normalizeBase(raw: string | undefined): string {
  const trimmed = (raw ?? "/").trim();
  if (trimmed === "" || trimmed === "/") return "/";
  const stripped = trimmed.replace(/^\/+|\/+$/g, "");
  return `/${stripped}/`;
}

async function runStep(
  label: string,
  command: readonly string[],
  cwd: string,
  env: Record<string, string>,
): Promise<void> {
  console.log(`\n==> ${label}`);
  const proc = Bun.spawn([...command], {
    cwd,
    env: { ...process.env, ...env },
    stdout: "inherit",
    stderr: "inherit",
  });
  const code = await proc.exited;
  if (code !== 0) {
    throw new Error(`${label} failed with exit code ${code}`);
  }
}

async function assertExists(relativePath: string): Promise<void> {
  const target = join(OUT_DIR, relativePath);
  try {
    await stat(target);
  } catch {
    throw new Error(`Expected static output missing: ${target}`);
  }
}

async function main(): Promise<void> {
  const base = normalizeBase(process.env.DOCS_BASE_PATH);
  const uiBase = `${base}ui/`;
  const arcBase = `${base}arc/`;

  console.log(`Building unified Barq static site`);
  console.log(`  Docs base: ${base}`);
  console.log(`  UI base:   ${uiBase}`);
  console.log(`  Arc base:  ${arcBase}`);
  console.log(`  Output:    ${OUT_DIR}`);

  await runStep("Validate docs-site", ["bun", "run", "check"], join(ROOT, "docs-site"), {
    DOCS_BASE_PATH: base,
  });

  await runStep("Build docs-site (Rspress)", ["bun", "run", "build"], join(ROOT, "docs-site"), {
    DOCS_BASE_PATH: base,
  });

  await runStep(
    "Build UI Gallery (packages/site, static prerender)",
    ["bun", "run", "build:static"],
    join(ROOT, "packages/site"),
    {
      BARQ_STATIC: "1",
      BARQ_BASE: uiBase,
    },
  );

  await runStep(
    "Build Arc Gallery (packages/arc-gallery, static prerender)",
    ["bun", "run", "build:static"],
    join(ROOT, "packages/arc-gallery"),
    {
      BARQ_STATIC: "1",
      BARQ_BASE: arcBase,
    },
  );

  console.log(`\n==> Assembling ${OUT_DIR}`);
  await rm(OUT_DIR, { recursive: true, force: true });
  await mkdir(OUT_DIR, { recursive: true });

  await cp(join(ROOT, "docs-site/doc_build"), OUT_DIR, { recursive: true });
  await cp(join(ROOT, "packages/site/dist/client"), join(OUT_DIR, "ui"), { recursive: true });
  await cp(join(ROOT, "packages/arc-gallery/dist/client"), join(OUT_DIR, "arc"), {
    recursive: true,
  });
  await writeFile(join(OUT_DIR, ".nojekyll"), "", "utf8");

  const required = [
    "index.html",
    "llms.txt",
    "llms-full.txt",
    "ui/index.html",
    "ui/404.html",
    "arc/index.html",
    "arc/404.html",
    ".nojekyll",
  ];
  for (const file of required) {
    await assertExists(file);
  }

  console.log(`\nUnified GitHub Pages bundle ready at ${OUT_DIR}`);
}

await main();

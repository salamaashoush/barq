/**
 * Validates Barq documentation site integrity:
 *   1. Every nav & sidebar internal doc route in rspress.config.ts exists on disk
 *   2. Every doc page in docs/ is linked in rspress.config.ts (no orphaned pages)
 *   3. Every internal markdown link `[text](/path)` and `href="/path"` in docs/ and theme/
 *      resolves to a real doc route, heading anchor, public asset, or mounted static gallery
 *   4. Every relative image / asset reference exists on disk
 *
 * Run: bun run check (from docs-site/)
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.join(here, '..');
const docsRoot = path.join(siteRoot, 'docs');
const themeRoot = path.join(siteRoot, 'theme');
const publicDir = path.join(docsRoot, 'public');
const repoRoot = path.join(siteRoot, '..');

interface Failure {
  file: string;
  line: number;
  message: string;
}

const failures: Failure[] = [];

function fail(file: string, line: number, message: string) {
  failures.push({ file: path.relative(repoRoot, file), line, message });
}

function walkFiles(
  dir: string,
  extensions: readonly string[],
  skipDirs: ReadonlySet<string> = new Set(),
  out: string[] = [],
): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (skipDirs.has(entry.name)) continue;
      walkFiles(path.join(dir, entry.name), extensions, skipDirs, out);
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

const markdownFiles = walkFiles(
  docsRoot,
  ['.md', '.mdx'],
  new Set(['public']),
).sort();
const themeFiles = walkFiles(themeRoot, ['.ts', '.tsx', '.css']).sort();

// ---------------------------------------------------------------------------
// Build index of doc routes & heading anchors
// ---------------------------------------------------------------------------

function slugify(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/`/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-');
}

const anchorsByRoute = new Map<string, Set<string>>();
for (const file of markdownFiles) {
  const rel = path.relative(docsRoot, file).replace(/\.mdx?$/, '');
  const normalized = rel.replace(/\/index$/, '');
  const route = `/${normalized === 'index' ? '' : normalized}`;
  const slugs = new Set<string>();
  let inFence = false;
  for (const raw of fs.readFileSync(file, 'utf8').split('\n')) {
    if (raw.trimStart().startsWith('```')) inFence = !inFence;
    if (inFence) continue;
    const h = /^#{1,6}\s+(.*)$/.exec(raw);
    if (h) slugs.add(slugify(h[1]!));
    const html = /<h[1-6][^>]*id="([^"]+)"/.exec(raw);
    if (html) slugs.add(html[1]!);
  }
  anchorsByRoute.set(route.replace(/\/$/, '') || '/', slugs);
}

// Sibling static Barq Start gallery apps mounted alongside the docs site
const STATIC_MOUNT_ROUTES = new Set(['/ui', '/arc']);

function validateInternalLink(
  file: string,
  line: number,
  target: string,
  fileDirRoute: string,
) {
  if (
    target.startsWith('http://') ||
    target.startsWith('https://') ||
    target.startsWith('mailto:') ||
    target.startsWith('#')
  ) {
    return;
  }

  const [routeRaw, anchor] = target.split('#');
  const resolvedRaw = routeRaw?.startsWith('/')
    ? routeRaw
    : path.posix.resolve(fileDirRoute, routeRaw ?? '');

  if (
    !anchor &&
    resolvedRaw &&
    fs.existsSync(path.join(publicDir, resolvedRaw))
  ) {
    return;
  }

  const route = resolvedRaw.replace(/\.html$/, '').replace(/\/$/, '') || '/';
  if (!anchor && STATIC_MOUNT_ROUTES.has(route)) return;

  const slugs = anchorsByRoute.get(route);
  if (!slugs) {
    fail(file, line, `broken internal link: ${target}`);
    return;
  }
  if (anchor && !slugs.has(anchor)) {
    fail(file, line, `anchor #${anchor} not found on ${route}`);
  }
}

// ---------------------------------------------------------------------------
// Check 1 — internal links and relative image/asset paths in docs/
// ---------------------------------------------------------------------------

const MD_LINK_RE =
  /(!?)\[[^\]]*\]\(([^)\s]+)\)|(?:href|src)="((?:\/|\.\.?\/)[^"#]*(?:#[^"]*)?)"/g;

for (const file of markdownFiles) {
  const fileDir = path.dirname(file);
  const fileDirRoute =
    `/${path.relative(docsRoot, fileDir)}`.replace(/\/\.$/, '') || '/';
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  let inFence = false;
  lines.forEach((raw, idx) => {
    if (raw.trimStart().startsWith('```')) inFence = !inFence;
    if (inFence) return;
    for (const m of raw.matchAll(MD_LINK_RE)) {
      const isImage = m[1] === '!';
      const target = m[2] ?? m[3];
      if (!target) continue;
      if (
        target.startsWith('http://') ||
        target.startsWith('https://') ||
        target.startsWith('mailto:') ||
        target.startsWith('#') ||
        target.startsWith('data:')
      ) {
        continue;
      }

      if (isImage) {
        const assetPath = target.startsWith('/')
          ? path.join(publicDir, target)
          : path.resolve(fileDir, target);
        if (!fs.existsSync(assetPath)) {
          fail(file, idx + 1, `missing image asset: ${target}`);
        }
        continue;
      }

      validateInternalLink(file, idx + 1, target, fileDirRoute);
    }
  });
}

// Check internal links inside theme components & landing data
const THEME_LINK_RE =
  /(?:href|docHref|actionHref)\s*[:=]\s*(?:withBase\()?['"](\/[^'"]+)['"]\)?/g;

for (const file of themeFiles) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((raw, idx) => {
    for (const m of raw.matchAll(THEME_LINK_RE)) {
      const target = m[1];
      if (!target) continue;
      validateInternalLink(file, idx + 1, target, '/');
    }
  });
}

// ---------------------------------------------------------------------------
// Check 2 — sidebar & nav route integrity in rspress.config.ts
// ---------------------------------------------------------------------------

const configPath = path.join(siteRoot, 'rspress.config.ts');
const configSrc = fs.readFileSync(configPath, 'utf8');
const configRoutes = new Set<string>();

for (const m of configSrc.matchAll(/link:\s*'(\/[^']+)'/g)) {
  const route = m[1]!.replace(/\/$/, '') || '/';
  configRoutes.add(route);
  if (STATIC_MOUNT_ROUTES.has(route)) continue;
  if (!anchorsByRoute.has(route)) {
    fail(configPath, 1, `sidebar/nav route does not exist on disk: ${route}`);
  }
}

for (const route of anchorsByRoute.keys()) {
  if (route === '/') continue;
  if (!configRoutes.has(route)) {
    fail(
      configPath,
      1,
      `orphaned doc page not linked in sidebar/nav: ${route}`,
    );
  }
}

// Check public icons & logos referenced in rspress.config.ts
for (const m of configSrc.matchAll(/(?:icon|light|dark):\s*'(\/[^']+)'/g)) {
  const asset = m[1]!;
  if (!fs.existsSync(path.join(publicDir, asset))) {
    fail(configPath, 1, `referenced public asset missing: ${asset}`);
  }
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

if (failures.length === 0) {
  console.log(
    `docs check passed — ${markdownFiles.length} pages, ${themeFiles.length} theme files, ${configRoutes.size} configured routes.`,
  );
  process.exit(0);
}

failures.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
for (const f of failures) {
  console.error(`${f.file}:${f.line}  ${f.message}`);
}
console.error(`\n${failures.length} docs check failure(s).`);
process.exit(1);

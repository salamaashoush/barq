import { stat } from "node:fs/promises";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "../..");
const DIST = resolve(ROOT, process.env.PAGES_OUT_DIR ?? "dist-pages");
const PORT = Number(process.env.PORT ?? 4321);

function normalizeBase(raw: string | undefined): string {
  const trimmed = (raw ?? "/barq/").trim();
  if (trimmed === "" || trimmed === "/") return "/";
  return `/${trimmed.replace(/^\/+|\/+$/g, "")}/`;
}

const base = normalizeBase(process.env.DOCS_BASE_PATH);

async function resolveFile(pathname: string): Promise<string | null> {
  if (base !== "/" && !pathname.startsWith(base)) return null;
  const rel = base === "/" ? pathname.replace(/^\/+/, "") : pathname.slice(base.length);
  const candidates =
    rel === "" || rel.endsWith("/")
      ? [join(DIST, rel, "index.html")]
      : [join(DIST, rel), join(DIST, rel, "index.html"), join(DIST, `${rel}.html`)];

  for (const candidate of candidates) {
    try {
      const info = await stat(candidate);
      if (info.isFile()) return candidate;
    } catch {
      // try next candidate
    }
  }
  return null;
}

const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const pathname = decodeURIComponent(url.pathname);
    if (base !== "/" && (pathname === "/" || pathname === base.slice(0, -1))) {
      return Response.redirect(`http://localhost:${PORT}${base}`, 302);
    }
    const file = await resolveFile(pathname);
    if (file !== null) return new Response(Bun.file(file));

    // Subpath-aware static 404 fallback
    for (const fallback of ["ui/404.html", "arc/404.html", "404.html"]) {
      const prefix = fallback.includes("/") ? `${base}${fallback.split("/")[0]}/` : base;
      if (!pathname.startsWith(prefix)) continue;
      const target = join(DIST, fallback);
      try {
        const info = await stat(target);
        if (info.isFile()) return new Response(Bun.file(target), { status: 404 });
      } catch {
        // continue
      }
    }
    return new Response("Not Found", { status: 404 });
  },
});

console.log(`Barq static Pages preview listening on http://localhost:${server.port}${base}`);
console.log(`  Landing & Docs: http://localhost:${server.port}${base}`);
console.log(`  UI Gallery:     http://localhost:${server.port}${base}ui/`);
console.log(`  Arc Gallery:    http://localhost:${server.port}${base}arc/`);

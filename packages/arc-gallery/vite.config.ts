import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import barq from "@barqjs/vite";
import { defineConfig } from "vite";

import { themeBootPlugin } from "./src/theme-boot-gen.ts";

function from(path: string): string {
  return fileURLToPath(new URL(path, import.meta.url));
}

function prerenderRoutes(): string[] {
  const routes = readdirSync(from("./src/routes"), { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.endsWith(".tsx") &&
        entry.name !== "__root.tsx" &&
        entry.name !== "index.tsx",
    )
    .map((entry) => `/${entry.name.slice(0, -4)}`)
    .toSorted();

  return ["/", ...routes, "/404"];
}

const isStatic = process.env.BARQ_STATIC === "1";

export default defineConfig({
  base: process.env.BARQ_BASE || "/",
  define: {
    "import.meta.env.VITE_STATIC": JSON.stringify(isStatic ? "1" : ""),
  },
  plugins: [
    themeBootPlugin(),
    barq({
      ssr: true,
      // The `bun` condition takes every `@barqjs/*` package to its `src`, on
      // both environments, so the gallery shows the code as it is now rather
      // than the last root build.
      conditions: ["bun"],
      start: {
        verify: true,
        ...(isStatic
          ? {
              prerender: {
                crawl: true,
                subfolderIndex: true,
                // Skip static file links (e.g. downloadable `/acme-office.svg` or `/media/poster.svg`).
                filter: (path) => !/\.[a-z0-9]+$/i.test(path),
                routes: prerenderRoutes(),
              },
            }
          : {}),
      },
      compiler: { strictCss: true },
    }),
  ],
  server: { port: 4700 },
  preview: { port: 4700 },
});

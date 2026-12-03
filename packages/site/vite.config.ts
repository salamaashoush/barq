import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import barq from "@barqjs/vite";
import { defineConfig } from "vite";

import { CATALOG } from "./src/blocks/catalog.ts";
import { GUIDES } from "./src/docs/guides/registry-data.ts";
import { themeBootPlugin } from "./src/theme-boot-gen.ts";

function from(path: string): string {
  return fileURLToPath(new URL(path, import.meta.url));
}

const CHART_SLUGS = ["area", "bar", "line", "pie", "radar", "radial", "tooltip"] as const;

function prerenderRoutes(): string[] {
  const components = readdirSync(from("./src/docs/examples"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `/docs/components/${entry.name}`)
    .toSorted();

  return [
    "/",
    "/colors",
    "/create",
    "/blocks",
    ...CATALOG.map((block) => `/blocks/${block.name}`),
    ...CHART_SLUGS.map((type) => `/charts/${type}`),
    ...GUIDES.map((guide) => `/docs/${guide.slug}`),
    "/docs/components",
    ...components,
    "/404",
  ];
}

const isStatic = process.env.BARQ_STATIC === "1";

/**
 * The site: what ui.shadcn.com is, over `@barqjs/ui`, rendered on the server.
 *
 * `@barqjs/ui` is aliased to its SOURCE rather than resolved as a package, and
 * that is the point: the compiler plugin then folds every `css` block and every
 * component on the way through, so what the browser receives is what a
 * consumer's build produces rather than what the runtime fallback produces.
 */
export default defineConfig({
  base: process.env.BARQ_BASE || "/",
  resolve: {
    alias: [
      { find: /^@barqjs\/ui$/, replacement: from("../ui/src/index.ts") },
      // The barrel carries sonner's `toast` and `Toaster`; the other pair has
      // this path of its own, and it is a component file rather than a
      // directory under `src`.
      { find: /^@barqjs\/ui\/toast$/, replacement: from("../ui/src/ui/toast.tsx") },
      { find: /^@barqjs\/ui\/(.*)$/, replacement: `${from("../ui/src")}/$1` },
      { find: /^@barqjs\/router$/, replacement: from("../router/dist/index.js") },
      { find: /^@barqjs\/router\/server$/, replacement: from("../router/dist/server.js") },
      { find: /^@barqjs\/router\/client$/, replacement: from("../router/dist/client.js") },
    ],
  },
  plugins: [
    themeBootPlugin(),
    barq({
      ssr: true,
      start: {
        verify: true,
        ...(isStatic
          ? {
              prerender: {
                crawl: true,
                subfolderIndex: true,
                routes: prerenderRoutes(),
              },
            }
          : {}),
      },
      compiler: { strictCss: true },
    }),
  ],
  server: { port: 5183 },
});

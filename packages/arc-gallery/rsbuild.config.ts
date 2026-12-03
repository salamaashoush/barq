import { pluginBarq } from "@barqjs/rsbuild";
import { defineConfig } from "@rsbuild/core";

export default defineConfig({
  plugins: [
    pluginBarq({
      ssr: true,
      start: true,
      // The `bun` condition takes every `@barqjs/*` package to its `src`, on
      // both environments, so the gallery shows the code as it is now rather
      // than the last root build.
      conditions: ["bun"],
      compiler: { strictCss: true },
    }),
  ],
  server: { port: 4700, strictPort: true },
});

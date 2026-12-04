import { type PreviewOrigin, servePreviewOrigin } from "@barqjs/arc-playground/origin";
import { pluginBarq } from "@barqjs/rsbuild";
import { type RsbuildPlugin, defineConfig } from "@rsbuild/core";

/** The playground's preview origin beside the dev server, as `vite.config.ts` runs it. */
function previewOrigin(): RsbuildPlugin {
  return {
    name: "arc-gallery:preview-origin",
    setup(api) {
      if (process.env.NODE_ENV === "production") return;
      let origin: PreviewOrigin | undefined;
      api.modifyRsbuildConfig(async (config, { mergeRsbuildConfig }) => {
        origin ??= await servePreviewOrigin();
        return mergeRsbuildConfig(config, {
          source: {
            define: { "import.meta.env.VITE_PREVIEW_ORIGIN": JSON.stringify(origin.origin) },
          },
        });
      });
      api.onCloseDevServer(async () => {
        await origin?.close();
      });
    },
  };
}

export default defineConfig({
  plugins: [
    previewOrigin(),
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

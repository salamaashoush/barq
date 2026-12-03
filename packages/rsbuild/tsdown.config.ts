import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["./src/index.ts"],
  format: ["esm"],
  outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
  dts: true,
  clean: true,
  deps: {
    neverBundle: [
      "@rsbuild/core",
      "@rspack/core",
      "@barqjs/compiler",
      /^@barqjs\/router(\/|$)/,
      /^@barqjs\/start(\/|$)/,
      /^srvx(\/|$)/,
    ],
  },
});

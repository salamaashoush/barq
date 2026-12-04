import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["./src/origin.ts"],
  format: ["esm"],
  outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
  dts: true,
  clean: true,
  deps: { neverBundle: ["esbuild-wasm"] },
});

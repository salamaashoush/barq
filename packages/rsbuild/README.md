# @barqjs/rsbuild

The barq Rsbuild plugin: compiles JSX, compiled atomic CSS, file routes, SSR, and full-stack `@barqjs/start` builds on Rspack.

## Usage

```ts
import { defineConfig } from "@rsbuild/core";
import { pluginBarq } from "@barqjs/rsbuild";

export default defineConfig({
  plugins: [pluginBarq()],
});
```

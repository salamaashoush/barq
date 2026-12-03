# @barqjs/rsbuild

The first-class Rsbuild plugin for Barq: compiles `.tsx`/`.jsx` and `@barqjs/css` through Barq's native Rust compiler, generates file-based routes, enforces `server-only` and `client-only` boundaries, and builds dual-environment (`web` + `node`) SSR and full-stack `@barqjs/start` applications on Rspack.

## Installation

```bash
bun add -d @barqjs/rsbuild @rsbuild/core
# or
npm install -D @barqjs/rsbuild @rsbuild/core
```

### Peer Dependencies & Requirements

- `@rsbuild/core` `>=1.0.0` (required)
- `@barqjs/router` (optional, enables file-based routing and `BARQ013` link checks)
- `@barqjs/start` (optional, enables server functions, SSR dev middleware, and runnable `dist/server/serve.js` output)
- Node.js `^20.19.0 || >=22.12.0` (or Bun)

## Quick Start

```ts
// rsbuild.config.ts
import { defineConfig } from "@rsbuild/core";
import { pluginBarq } from "@barqjs/rsbuild";

export default defineConfig({
  plugins: [pluginBarq({ ssr: true, start: true })],
});
```

Common plugin presets:

```ts
import { pluginBarq } from "@barqjs/rsbuild";

pluginBarq({ ssr: true, start: true }); // Full-stack SSR + server functions + dist/server/serve.js
pluginBarq({ start: { spa: true } }); // Client-rendered SPA shell + server functions
pluginBarq(); // Native Barq compiler + compiled atomic CSS alone
```

(`pluginBarq` is also exported as the default export.)

## Options

`pluginBarq(options?: BarqRsbuildOptions)` accepts:

- **`ssr`** (`boolean`, default `false`): Enables server-side rendering across both `web` and `node` Rsbuild environments and compiles hydratable markup on both halves.
- **`start`** (`boolean | StartOptions`): Enables the `@barqjs/start` server half—server functions, SSR dev middleware, client/route asset manifests (`barq-assets.json`), and runnable `dist/server/serve.js` output (`true` is `{}`). `StartOptions` supports:
  - `server`: Runtime options forwarded to the generated `dist/server/serve.js` entry.
  - `spa`: `boolean | string` — serve a client SPA shell (defaults to `"index.html"` when `true`) instead of SSR pages.
- **`router`** (`boolean | RouterOptions`): File-based routing (`src/routes` -> `src/routeTree.gen.ts`) with route code splitting and `BARQ013` `<Link to>` verification. Automatically enabled when `src/routes` exists unless set to `false`. `RouterOptions` supports `routesDir`, `routeTree` (`string | false`), and `codeSplitting` (default `true`).
- **`dev`** (`boolean`, default `true`): Prepends the `"development"` export condition and emits dev-only compiler diagnostics during `rsbuild dev`.
- **`refresh`** (`{ disabled?: boolean }`): Controls in-place HMR during `rsbuild dev` (`{ disabled: true }` sets `dev.hmr = false`).
- **`conditions`** (`readonly string[]`): Extra export conditions prepended to **both** `web` and `node` environments (for example, `["bun"]` in a workspace monorepo). The `"barq"` condition (`BARQ_CONDITION`) is automatically prepended unless `compiler.compilePackages === false`.
- **`compiler`** (`BarqCompilerOptions`): Options forwarded to `@barqjs/compiler`, including `strictCss`, `diagnostics`, `checks`, `defaultCategory`, `templates`, `optimize`, `passes`, `sourceNames`, `compilePackages`, `resolveImports`, `routes`, `target` (`"dom" | "universal"`), `moduleSource`, `coreSource`, `cssSource`, `serverSource`, `startSource`, `clientSource`, `routerSource`, `renderers`, `boundaries`, and `intrinsics`. Package-declared `barq.boundaries` and `barq.intrinsics` in `node_modules` are discovered automatically.

## Boundary Modules (`@barqjs/rsbuild/boundary-modules`)

Guard modules that must stay strictly on one side of the bundle split:

```ts
import "server-only"; // Fails the build if reached by the browser (`web`) bundle
```

```ts
import "client-only"; // Fails the build if reached by the server (`node`) bundle
```

To register their TypeScript ambient module declarations, add a triple-slash reference in your app's `env.d.ts` or `tsconfig.json`:

```ts
/// <reference types="@barqjs/rsbuild/boundary-modules" />
```

## What It Handles Automatically

- **Native Rust compilation**: Runs `@barqjs/compiler` (`order: "pre"`) before Rspack's SWC transform for `.tsx`/`.jsx`, route files, `@barqjs/css` modules, and server-function modules.
- **Production CSS atom gathering**: Deduplicates and orders `@barqjs/css` atomic rules into a hashed `static/css/barq-atoms.<hash>.css` asset during `optimize-size`.
- **Dual-environment SSR & dev middleware**: Configures `web` (`dist/client`) and `node` (`dist/server`) environments, watches `src/routes` in dev, and mounts the SSR/server-function request handler directly into Rsbuild's dev server.
- **Vite-compatible `?raw` imports**: Handles `?raw` resource queries as `asset/source` for any file extension.

## Comparison with `@barqjs/vite`

Both plugins drive the exact same native `@barqjs/compiler`, `@barqjs/css` atom pipeline, `@barqjs/router` file-route generator, and `@barqjs/start` runtime. Choose `@barqjs/rsbuild` when you want Rspack's build throughput or an existing Rsbuild/Rspack toolchain; choose `@barqjs/vite` when you want Vite's ecosystem plugins or the Vite-specific build features below.

| Capability | `@barqjs/rsbuild` | `@barqjs/vite` |
| --- | --- | --- |
| Bundler | Rsbuild / Rspack | Vite 8 / Rolldown |
| Plugin factory | `pluginBarq(options)` | `barq(options)` |
| Native Rust compiler & `@barqjs/css` atom gathering | Yes | Yes |
| File routes (`@barqjs/router`) & code splitting | Yes | Yes |
| Dual-environment SSR + `@barqjs/start` server functions | Yes (`web` + `node`) | Yes (`client` + `ssr`) |
| `server-only` / `client-only` boundary enforcement | Yes | Yes |
| Custom renderers, boundaries & intrinsics discovery | Yes | Yes |
| Static `prerender`, `verify`, `env.ts` virtual env, Cloudflare/Nitro host SSR | Not yet | Yes |

## Exports & Subpaths

### `@barqjs/rsbuild`

| Export | Kind | Description |
| --- | --- | --- |
| `pluginBarq` (and `default`) | Function | Creates the `barq:rsbuild` `RsbuildPlugin` |
| `BARQ_CONDITION` | Constant | `"barq"` export condition string |
| `BarqRsbuildOptions`, `BarqCompilerOptions`, `RouterOptions`, `StartOptions`, `RefreshOptions`, `BoundaryEntry`, `IntrinsicEntry`, `RendererEntry` | Types | Configuration and compiler option types |

### `@barqjs/rsbuild/boundary-modules`

Ambient TypeScript declarations (`declare module "server-only" {}` and `declare module "client-only" {}`).

## Documentation & Links

- **Docs**: https://salamaashoush.github.io/barq/
- **Build Plugins**: https://salamaashoush.github.io/barq/compiler/build-plugins
- **Repository**: https://github.com/salamaashoush/barq

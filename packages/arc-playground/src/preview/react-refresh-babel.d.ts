// react-refresh ships its Babel plugin without types, and the ones on
// DefinitelyTyped describe it against Babel 7's API; it runs here on Babel 8,
// as a plugin like any other.
declare module "react-refresh/babel" {
  import type { transform } from "@babel/standalone";

  type PluginItem = NonNullable<NonNullable<Parameters<typeof transform>[1]>["plugins"]>[number];
  const plugin: Extract<PluginItem, (...args: never[]) => unknown>;
  export default plugin;
}

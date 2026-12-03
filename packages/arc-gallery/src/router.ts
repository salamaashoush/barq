import { routeTree } from "./routeTree.gen.ts";

const rawBase = (import.meta.env.BASE_URL ?? "/").replace(/\/+$/, "");
const basepath = rawBase === "" ? undefined : rawBase;

export const config = {
  routeTree,
  ...(basepath === undefined ? {} : { basepath }),
  defaults: { preload: "intent" as const },
};

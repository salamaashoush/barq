const RAW_BASE = import.meta.env.BASE_URL ?? "/";
const BASE = RAW_BASE.replace(/\/+$/, "");

/** Prefix a root-relative path with the deployment base (`BASE_URL`). */
export function asset(path: string): string {
  if (!path.startsWith("/")) return path;
  return BASE === "" ? path : `${BASE}${path}`;
}

/** True when built as a static site (`BARQ_STATIC=1`) with no live backend APIs. */
export const IS_STATIC = import.meta.env.VITE_STATIC === "1";

const siblingRoot = RAW_BASE.endsWith("/arc/") ? RAW_BASE.slice(0, -4) : null;

export const ECOSYSTEM_LINKS = [
  { label: "Barq Docs", href: siblingRoot ?? "https://salamaashoush.github.io/barq/" },
  {
    label: "UI Gallery",
    href: siblingRoot === null ? "https://salamaashoush.github.io/barq/ui/" : `${siblingRoot}ui/`,
  },
] as const;

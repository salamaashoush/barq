import type { Demos } from "../../gallery/types.ts";
import Preview from "./preview.tsx";
import preview from "./preview.tsx?raw";

export const demos: Demos = {
  preview: { component: Preview, code: preview },
};

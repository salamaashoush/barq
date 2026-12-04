import type { Demos } from "../../gallery/types.ts";
import LiveReload from "./live-reload.tsx";
import liveReload from "./live-reload.tsx?raw";

export const demos: Demos = {
  "live-reload": { component: LiveReload, code: liveReload },
};

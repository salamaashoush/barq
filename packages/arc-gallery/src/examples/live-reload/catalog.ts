import type { GroupCatalog } from "../../gallery/types.ts";

export const catalog: GroupCatalog = {
  slug: "live-reload",
  title: "Live reload",
  description:
    "A preview that takes each edit in place, as Vite's dev server does: React components refreshed with their state kept, stylesheets swapped, modules updated through import.meta.hot.",
  examples: [
    {
      id: "live-reload",
      title: "Live reload",
      description:
        "Edits reach the running page without reloading it. Click the counter and type a note, then edit Counter.tsx: React Fast Refresh re-renders it in place and both keep their state. A stylesheet swaps in place; clock.ts stops its timer through import.meta.hot's dispose and keeps its start time in data. A change nothing accepts reloads the page with its console kept, and a half-typed edit that does not compile leaves the page and its state as they were.",
      covers: ["previewServer", "PREVIEW_REFRESH", "PreviewFrame", "previewConsole"],
    },
  ],
};

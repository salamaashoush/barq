import type { GroupCatalog } from "../../gallery/types.ts";

export const catalog: GroupCatalog = {
  slug: "playground",
  title: "Playground",
  description:
    "A project's files run as an app on an origin of their own, each file built on its own as typing pauses, behind a browser's bar.",
  examples: [
    {
      id: "preview",
      title: "Preview",
      description:
        "A React app with routes, a worker, a .wasm file, an SVG and a stylesheet, served by a service worker from the files beside it. Its npm packages install from the registry at the versions package.json pins, react-query on the app's one React, and the lock lands in .playground/lock.json. Edits rebuild when typing pauses and update the page in place, components keeping their state; one that does not compile leaves the last good build running, draws its errors over the page and lists its problems. The Console holds what the page and its worker log, objects opened as they are now, and errors traced to their line, with a prompt that runs in the page. The page cannot reach this one, and opens in a tab of its own.",
      covers: [
        "previewServer",
        "PreviewFrame",
        "previewConsole",
        "PreviewConsoleView",
        "PreviewOverlay",
        "ConsoleLogView",
        "hostPreview",
        "VirtualFs",
      ],
    },
  ],
};

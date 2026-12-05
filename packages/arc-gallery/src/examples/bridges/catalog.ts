import type { GroupCatalog } from "../../gallery/types.ts";

export const catalog: GroupCatalog = {
  slug: "bridges",
  title: "Preview bridges",
  description:
    "How a domain playground reaches into the app it previews without sharing objects with it: routes the preview origin answers from the playground, services its pages call, providers loaded before the app, and virtual modules the playground writes.",
  examples: [
    {
      id: "wallet-bridge",
      title: "Wallet bridge",
      description:
        "The app runs on its own origin and finds a wallet on window, put there by a provider the playground loads before it. Each signature request is a service call, approved or denied here, where the app cannot draw over it. Balances come from a route: the app fetches /api/balance from its own origin and the playground answers. The network is a virtual module; switching it updates the app in place.",
      covers: ["PreviewAdapter", "previewServer", "PreviewFrame", "PREVIEW_BRIDGE_KEY"],
    },
  ],
};

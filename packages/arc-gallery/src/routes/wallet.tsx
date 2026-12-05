import { createFileRoute } from "@barqjs/router";

import { catalog } from "../examples/wallet/catalog.ts";
import { demos } from "../examples/wallet/index.ts";
import { GroupPage } from "../gallery/example.tsx";

export const Route = createFileRoute("/wallet")({
  component: () => <GroupPage catalog={catalog} demos={demos} />,
  staticData: { crumb: "Wallet" },
  head: { meta: [{ title: "Wallet | arc gallery" }] },
});

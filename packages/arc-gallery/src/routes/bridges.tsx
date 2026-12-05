import { createFileRoute } from "@barqjs/router";

import { catalog } from "../examples/bridges/catalog.ts";
import { demos } from "../examples/bridges/index.ts";
import { GroupPage } from "../gallery/example.tsx";

export const Route = createFileRoute("/bridges")({
  component: () => <GroupPage catalog={catalog} demos={demos} />,
  staticData: { crumb: "Preview bridges" },
  head: { meta: [{ title: "Preview bridges | arc gallery" }] },
});

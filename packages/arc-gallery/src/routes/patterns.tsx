import { createFileRoute } from "@barqjs/router";

import { catalog } from "../examples/patterns/catalog.ts";
import { demos } from "../examples/patterns/index.ts";
import { GroupPage } from "../gallery/example.tsx";

export const Route = createFileRoute("/patterns")({
  component: () => <GroupPage catalog={catalog} demos={demos} />,
  staticData: { crumb: "Product patterns" },
  head: { meta: [{ title: "Product patterns | arc gallery" }] },
});

import { createFileRoute } from "@barqjs/router";

import { catalog } from "../examples/composed/catalog.ts";
import { demos } from "../examples/composed/index.ts";
import { GroupPage } from "../gallery/example.tsx";

export const Route = createFileRoute("/composed")({
  component: () => <GroupPage catalog={catalog} demos={demos} />,
  staticData: { crumb: "Composed playground" },
  head: { meta: [{ title: "Composed playground | arc gallery" }] },
});

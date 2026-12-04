import { createFileRoute } from "@barqjs/router";

import { catalog } from "../examples/playground/catalog.ts";
import { demos } from "../examples/playground/index.ts";
import { GroupPage } from "../gallery/example.tsx";

export const Route = createFileRoute("/playground")({
  component: () => <GroupPage catalog={catalog} demos={demos} />,
  staticData: { crumb: "Playground" },
  head: { meta: [{ title: "Playground | arc gallery" }] },
});

import { createFileRoute } from "@barqjs/router";

import { catalog } from "../examples/live-reload/catalog.ts";
import { demos } from "../examples/live-reload/index.ts";
import { GroupPage } from "../gallery/example.tsx";

export const Route = createFileRoute("/live-reload")({
  component: () => <GroupPage catalog={catalog} demos={demos} />,
  staticData: { crumb: "Live reload" },
  head: { meta: [{ title: "Live reload | arc gallery" }] },
});

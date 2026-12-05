import { ContextPicker } from "../context-picker.tsx";
import { mountIsland } from "../island.tsx";
import { ProviderPicker } from "../provider-picker.tsx";

/** One island on the page and one inside another element's shadow root, both styled from the page. */
function view() {
  return (
    <>
      <ContextPicker
        label="Account"
        groups={[{ id: "accounts", label: "Accounts", options: [{ id: "alice", label: "alice" }] }]}
        trigger={{ label: "alice" }}
        onSelect={() => {}}
      />
      <ProviderPicker
        open
        onOpenChange={() => {}}
        providers={[{ id: "dev", name: "Development wallet", available: true }]}
        connect={async () => {}}
        footer={<span>Terms</span>}
      />
    </>
  );
}

const page = document.createElement("div");
page.id = "wallet";
document.body.append(page);
mountIsland(page, {}, view);

const outer = document.createElement("div");
outer.id = "outer";
document.body.append(outer);
const nested = document.createElement("div");
outer.attachShadow({ mode: "open" }).append(nested);
mountIsland(nested, {}, view);

interface ReadyWindow {
  __ready: boolean;
}

(window as unknown as ReadyWindow).__ready = true;

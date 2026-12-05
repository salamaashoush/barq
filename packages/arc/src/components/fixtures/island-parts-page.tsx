import { ContextPicker } from "../context-picker.tsx";
import { mountIsland } from "../island.tsx";
import { ResponsiveOverlay } from "../responsive-overlay.tsx";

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
      <ResponsiveOverlay open heading="Connect" footer={<span>Terms</span>}>
        <p>Wallets</p>
      </ResponsiveOverlay>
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

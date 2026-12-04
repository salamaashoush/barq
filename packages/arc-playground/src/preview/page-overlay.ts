import type { OverlayContent } from "./protocol.ts";

const STYLE = `
:host { all: initial; }
.scrim { position: fixed; inset: 0; z-index: 2147483647; display: grid; place-items: start center;
  padding: 48px 16px; overflow: auto; background: rgb(0 0 0 / 0.45);
  font: 13px/1.5 system-ui, sans-serif; color-scheme: light dark; }
.panel { box-sizing: border-box; width: min(760px, 100%); border-radius: 6px; padding: 16px;
  background: Canvas; color: CanvasText; border: 1px solid color-mix(in oklab, CanvasText 18%, transparent);
  border-top: 3px solid #d93025; box-shadow: 0 8px 32px rgb(0 0 0 / 0.3); }
.head { display: flex; align-items: center; gap: 8px; }
h1 { flex: 1; margin: 0; font-size: 13px; font-weight: 600; color: #d93025; }
button { font: inherit; height: 24px; padding: 0 8px; border-radius: 4px; cursor: pointer;
  border: 1px solid color-mix(in oklab, CanvasText 25%, transparent); background: transparent; color: inherit; }
pre { margin: 8px 0 0; white-space: pre-wrap; font: 12px/1.5 ui-monospace, monospace; }
ol { margin: 8px 0 0; padding: 0; list-style: none; font: 12px/1.6 ui-monospace, monospace; opacity: 0.8; }
`;

let current: HTMLElement | undefined;

/**
 * The error overlay of a preview opened in a tab of its own, which has no
 * playground drawn over it: what the playground's overlay says, its frames
 * already mapped by the host, in a shadow root so the app's styles do not
 * reach it.
 */
export function drawOverlay(content: OverlayContent | undefined): void {
  current?.remove();
  current = undefined;
  if (content === undefined) return;
  const holder = document.createElement("barq-preview-overlay");
  const root = holder.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = STYLE;
  const scrim = document.createElement("div");
  scrim.className = "scrim";
  const panel = document.createElement("section");
  panel.className = "panel";
  panel.setAttribute("role", "alertdialog");
  panel.setAttribute("aria-label", content.title);
  const head = document.createElement("div");
  head.className = "head";
  const title = document.createElement("h1");
  title.textContent = content.title;
  const dismiss = document.createElement("button");
  dismiss.type = "button";
  dismiss.textContent = "Dismiss";
  dismiss.addEventListener("click", () => drawOverlay(undefined));
  head.append(title, dismiss);
  const message = document.createElement("pre");
  message.textContent = content.message;
  const frames = document.createElement("ol");
  for (const frame of content.frames) {
    const item = document.createElement("li");
    item.textContent = frame;
    frames.append(item);
  }
  panel.append(head, message, frames);
  scrim.append(panel);
  root.append(style, scrim);
  document.documentElement.append(holder);
  current = holder;
}

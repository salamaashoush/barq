import { afterEach, describe, expect, test } from "bun:test";
import { createSignal, flush } from "@barqjs/core";
import { virtualFs } from "@barqjs/arc-workbench";
import { ariaViolations, render, screen, tick, user } from "@barqjs/testing";

import { PreviewFrame } from "./frame.tsx";
import { PREVIEW_SANDBOX } from "./host.ts";
import type { ContextEvent, NavigateMessage } from "./protocol.ts";
import type { PreviewServer, PreviewStatus } from "./server.ts";
import { SRCDOC_SANDBOX } from "./srcdoc.ts";

const ORIGIN = "http://127.0.0.1:4701";

async function settle(): Promise<void> {
  flush();
  await tick();
  flush();
}

function fakeServer() {
  const [status, setStatus] = createSignal<PreviewStatus>({
    state: "building",
    revision: 0,
    problems: [],
    tests: [],
  });
  const server: PreviewServer = {
    fs: virtualFs({ "a.ts": "const a = ;\n" }),
    adapter: undefined,
    tests: undefined,
    testSetup: () => [],
    status,
    source: () => undefined,
    snapshot: () => undefined,
    declarations: () => Promise.resolve({}),
    respond: () => Promise.resolve({ status: 404, headers: {}, body: "" }),
    build: () => Promise.resolve(status()),
    onUpdate: () => () => {},
    dispose: () => {},
  };
  return { server, setStatus };
}

interface FramedPage {
  frame: HTMLIFrameElement;
  sent: NavigateMessage[];
}

function page(): FramedPage {
  const frame = document.querySelector<HTMLIFrameElement>('[data-slot="preview-page"]')!;
  const sent: NavigateMessage[] = [];
  Object.defineProperty(frame, "contentWindow", {
    configurable: true,
    value: { postMessage: (message: NavigateMessage) => sent.push(message) },
  });
  return { frame, sent };
}

function fromPage(frame: HTMLIFrameElement, data: unknown, origin = ORIGIN): void {
  window.dispatchEvent(
    new MessageEvent("message", { data, origin, source: frame.contentWindow as Window }),
  );
}

const opened: string[] = [];
const realOpen = window.open;
afterEach(() => {
  window.open = realOpen;
  opened.length = 0;
});

describe("PreviewFrame", () => {
  test("frames the preview origin, sandboxed, with a browser's bar", async () => {
    const { server } = fakeServer();
    render(() => <PreviewFrame server={server} origin={`${ORIGIN}/`} path="/start" />);
    await settle();
    const { frame } = page();
    expect(frame.getAttribute("src")).toBe(`${ORIGIN}/start`);
    expect(frame.getAttribute("sandbox")).toBe(PREVIEW_SANDBOX);
    expect(frame.getAttribute("sandbox")).not.toContain("allow-top-navigation");
    expect(frame.getAttribute("title")).toBe("Preview");
    for (const name of ["Back", "Forward", "Reload", "Open in a new tab"]) {
      expect(screen.getByRole("button", { name })).toBeDefined();
    }
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Address" }).value).toBe("/start");
    expect(screen.getByRole("status").textContent).toContain("Building");
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("drives the page and follows where it goes", async () => {
    const { server, setStatus } = fakeServer();
    const seen: string[] = [];
    render(() => (
      <PreviewFrame server={server} origin={ORIGIN} onLocation={(path) => seen.push(path)} />
    ));
    await settle();
    const { frame, sent } = page();

    await user.click(screen.getByRole("button", { name: "Back" }));
    await user.click(screen.getByRole("button", { name: "Forward" }));
    await user.click(screen.getByRole("button", { name: "Reload" }));
    const address = screen.getByRole<HTMLInputElement>("textbox", { name: "Address" });
    await user.clear(address);
    await user.type(address, "users/7{Enter}");
    expect(sent).toEqual([
      { type: "barq-preview:navigate", action: "back" },
      { type: "barq-preview:navigate", action: "forward" },
      { type: "barq-preview:navigate", action: "reload" },
      { type: "barq-preview:navigate", action: "go", url: "/users/7" },
    ]);

    setStatus({ state: "ready", revision: 1, problems: [], tests: [] });
    await settle();
    fromPage(frame, { type: "barq-preview:location", url: "/", kind: "load" });
    fromPage(frame, { type: "barq-preview:location", url: "/about", kind: "push" });
    fromPage(
      frame,
      { type: "barq-preview:location", url: "/elsewhere", kind: "push" },
      "http://evil.test",
    );
    await settle();
    expect(address.value).toBe("/about");
    expect(seen).toEqual(["/", "/about"]);
    expect(screen.getByRole("status").textContent).toContain("Running");

    sent.length = 0;
    setStatus({
      state: "failed",
      revision: 1,
      problems: [
        { severity: "error", message: "x", location: { uri: "a.ts", line: 1 } },
        {
          severity: "warning",
          message: "a peer is pinned elsewhere",
          location: { uri: "a.ts", line: 1 },
        },
      ],
      tests: [],
    });
    await settle();
    expect(sent).toEqual([]);
    const status = document.querySelector('[data-slot="preview-status"]');
    expect(status?.textContent).toContain("1 error");
    expect(status?.textContent).toContain("1 warning");
    const overlay = screen.getByRole("alertdialog", { name: "The build failed" });
    expect(overlay.textContent).toContain("x");
    expect(overlay.textContent).toContain("const a = ;");
    expect(overlay.textContent).not.toContain("a peer is pinned elsewhere");
    // A new build reaches the page over its session, as a hot update, rather
    // than as a reload of the frame.
    setStatus({ state: "ready", revision: 2, problems: [], tests: [] });
    await settle();
    expect(sent).toEqual([]);

    window.open = ((url: string, target: string) => {
      opened.push(`${url} ${target}`);
      return null;
    }) as typeof window.open;
    await user.click(screen.getByRole("button", { name: "Open in a new tab" }));
    expect(opened).toEqual([`${ORIGIN}/about _blank`]);
  });

  test("an update the page took clears the errors drawn over it", async () => {
    const { server, setStatus } = fakeServer();
    setStatus({ state: "ready", revision: 1, problems: [], tests: [] });
    render(() => <PreviewFrame server={server} origin={ORIGIN} />);
    await settle();
    const frame = document.querySelector<HTMLIFrameElement>('[data-slot="preview-page"]')!;
    const ports: MessagePort[] = [];
    Object.defineProperty(frame, "contentWindow", {
      configurable: true,
      value: {
        closed: false,
        postMessage: (_message: unknown, _origin: string, transfer?: Transferable[]) => {
          ports.push(...((transfer ?? []) as MessagePort[]));
        },
      },
    });
    fromPage(frame, { type: "barq-preview:hello", url: "/", revision: 1 });
    await settle();
    const port = ports[0]!;
    port.start();
    const exception: ContextEvent = {
      type: "exception",
      time: 0,
      kind: "error",
      value: { kind: "string", text: "boom" },
    };
    port.postMessage(exception);
    await Bun.sleep(20);
    await settle();
    expect(screen.getByRole("alertdialog", { name: "Uncaught" }).textContent).toContain("boom");
    const updated: ContextEvent = {
      type: "hot",
      status: "updated",
      revision: 2,
      modules: ["/src/App.tsx"],
    };
    port.postMessage(updated);
    await Bun.sleep(20);
    await settle();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  test("draws the page at a device's width", async () => {
    const { server } = fakeServer();
    render(() => <PreviewFrame server={server} origin={ORIGIN} />);
    await settle();
    const { frame } = page();
    const width = screen.getByRole<HTMLSelectElement>("combobox", { name: "Width" });
    expect([...width.options].map((one) => one.textContent)).toEqual([
      "Fill",
      "390 px",
      "768 px",
      "1280 px",
    ]);
    width.value = "390";
    width.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    expect(frame.style.getPropertyValue("--preview-width")).toBe("390px");
    width.value = "";
    width.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    expect(frame.style.getPropertyValue("--preview-width")).toBe("");
  });

  test("falls back to opaque-origin srcdoc sandbox when no cross-origin preview origin is configured", async () => {
    const { server, setStatus } = fakeServer();
    server.snapshot = () => ({
      revision: 1,
      files: new Map([
        [
          "index.html",
          { text: '<!doctype html><html><body><div id="root">hi</div></body></html>' },
        ],
      ]),
      imports: {},
      providers: [],
      refresh: false,
      tailwind: false,
    });
    setStatus({ state: "ready", revision: 1, problems: [], tests: [] });
    render(() => <PreviewFrame server={server} />);
    await settle();
    const frame = document.querySelector<HTMLIFrameElement>('[data-slot="preview-page"]')!;
    expect(frame.getAttribute("sandbox")).toBe(SRCDOC_SANDBOX);
    expect(frame.getAttribute("sandbox")).not.toContain("allow-same-origin");
    expect(frame.getAttribute("src")).toBeNull();
    expect(frame.getAttribute("srcdoc")).toContain("barq-preview:srcdoc-ready");
    expect(screen.queryByRole("link", { name: "Open in new tab" })).toBeNull();
  });
});

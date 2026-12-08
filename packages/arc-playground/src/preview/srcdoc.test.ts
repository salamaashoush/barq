import { describe, expect, test } from "bun:test";
import { virtualFs } from "@barqjs/arc-workbench";

import {
  SRCDOC_SANDBOX,
  buildSrcdocHtml,
  hasCrossOriginPreview,
  hostSrcdocPreview,
  rewriteSrcdocSpecifiers,
} from "./srcdoc.ts";
import { isTestFile, previewServer } from "./server.ts";
import { buildSrcdocTestHtml, srcdocTestProvider } from "../tests/srcdoc.ts";

describe("srcdoc preview helpers", () => {
  test("SRCDOC_SANDBOX never grants allow-same-origin or allow-top-navigation", () => {
    const tokens = SRCDOC_SANDBOX.split(/\s+/);
    expect(tokens).toContain("allow-scripts");
    expect(tokens).not.toContain("allow-same-origin");
    expect(tokens).not.toContain("allow-top-navigation");
  });

  test("hasCrossOriginPreview rejects empty, invalid, and same-origin URLs", () => {
    expect(hasCrossOriginPreview(undefined)).toBe(false);
    expect(hasCrossOriginPreview("")).toBe(false);
    expect(hasCrossOriginPreview("   ")).toBe(false);
    expect(hasCrossOriginPreview("not-a-url")).toBe(false);
    expect(hasCrossOriginPreview(location.origin)).toBe(false);
    expect(hasCrossOriginPreview("https://preview.example.com")).toBe(true);
  });

  test("rewriteSrcdocSpecifiers rewrites root-relative static, side-effect, and dynamic imports", () => {
    const input = [
      'import { a } from "/src/a.ts";',
      'export { b } from "/@deps/pkg/index.js";',
      'import "/src/styles.css";',
      'const mod = await import("/src/lazy.ts");',
      'import external from "https://cdn.example.com/x.js";',
      'import bare from "react";',
    ].join("\n");

    const output = rewriteSrcdocSpecifiers(input);
    expect(output).toContain('from "__barq__/src/a.ts"');
    expect(output).toContain('from "__barq__/@deps/pkg/index.js"');
    expect(output).toContain('import "__barq__/src/styles.css"');
    expect(output).toContain('import("__barq__/src/lazy.ts")');
    expect(output).toContain('from "https://cdn.example.com/x.js"');
    expect(output).toContain('from "react"');

    const chunkOut = rewriteSrcdocSpecifiers(
      'import { helper } from "./chunk-ABC.js";\nexport * from "../shared/util.js";\n',
      "/@deps/@pactbox/react@0.1.0/index.js",
    );
    expect(chunkOut).toContain('from "__barq__/@deps/@pactbox/react@0.1.0/chunk-ABC.js"');
    expect(chunkOut).toContain('from "__barq__/@deps/@pactbox/shared/util.js"');
  });

  test("buildSrcdocHtml bundles workspace modules, inlines local CSS, extracts entries, and injects Tailwind", async () => {
    const fs = virtualFs({
      "index.html":
        '<!doctype html><html><head><link rel="stylesheet" href="/base.css" /></head><body><div id="root"></div><script type="module" src="/src/main.ts"></script></body></html>',
      "base.css": '@import "tailwindcss";\nbody { margin: 0; }\n',
      src: {
        "main.ts": 'import { msg } from "./msg";\ndocument.body.dataset.msg = msg;\n',
        "msg.ts": 'export const msg = "hello";\n',
      },
    });
    const server = previewServer({ fs });
    try {
      const status = await server.build();
      expect(status.state).toBe("ready");
      const snap = server.snapshot();
      expect(snap).toBeDefined();
      expect(snap!.tailwind).toBe(true);

      const html = buildSrcdocHtml(snap!, "test-token", "/");
      expect(html).toContain("@tailwindcss/browser@4");
      expect(html).toContain('<style data-barq-css="base.css">');
      expect(html).not.toContain('<script type="module" src="/src/main.ts">');
      expect(html).toContain('"entries":["__barq__/src/main.ts"]');
      expect(html).toContain('"token":"test-token"');
      expect(html).toContain("__barq__/src/msg.ts");
    } finally {
      server.dispose();
    }
  });
});

interface StreamPortMessage {
  type: string;
  id?: number;
  status?: number;
  chunk?: string;
  headers?: Readonly<Record<string, string>>;
}

interface FakeFrameWindow {
  postMessage: (data: unknown, origin: string, transfer?: Transferable[]) => void;
}

describe("srcdoc streaming SSE over MessagePort", () => {
  test("streams text/event-stream ReadableStream chunks incrementally and supports cancellation", async () => {
    const encoder = new TextEncoder();
    let streamController: ReadableStreamDefaultController<Uint8Array> | undefined;
    let cancelled = false;

    const fs = virtualFs({
      "index.html": "<!doctype html><html><body>hi</body></html>",
    });
    const server = previewServer({
      fs,
      adapter: {
        routes: [
          {
            prefix: "/sse/live",
            handle: () =>
              new Response(
                new ReadableStream<Uint8Array>({
                  start(controller) {
                    streamController = controller;
                  },
                  cancel() {
                    cancelled = true;
                  },
                }),
                { status: 200, headers: { "content-type": "text/event-stream; charset=utf-8" } },
              ),
          },
          {
            prefix: "/sse/oneshot",
            handle: () =>
              new Response('event: block\ndata: {"height":1}\n\n', {
                status: 200,
                headers: { "content-type": "text/event-stream" },
              }),
          },
        ],
      },
    });

    let clientFetchPort: MessagePort | undefined;
    const fakeWindow: FakeFrameWindow = {
      postMessage(_data, _origin, transfer) {
        clientFetchPort = transfer?.[0] as MessagePort | undefined;
      },
    };
    const fakeFrame = { contentWindow: fakeWindow } as unknown as HTMLIFrameElement;
    const token = "sse-test-token";
    const stop = hostSrcdocPreview({
      server,
      getFrame: () => fakeFrame,
      getToken: () => token,
    });

    try {
      await server.build();
      window.dispatchEvent(
        new MessageEvent("message", {
          source: fakeWindow as unknown as MessageEventSource,
          data: { type: "barq-preview:srcdoc-ready", token, url: "/", revision: 1 },
        }),
      );
      expect(clientFetchPort).toBeDefined();

      const received: StreamPortMessage[] = [];
      const waiters: (() => void)[] = [];
      function nextMatching(
        predicate: (msg: StreamPortMessage) => boolean,
      ): Promise<StreamPortMessage> {
        const already = received.find(predicate);
        if (already !== undefined) return Promise.resolve(already);
        return new Promise((resolve) => {
          function check(): void {
            const hit = received.find(predicate);
            if (hit !== undefined) resolve(hit);
            else waiters.push(check);
          }
          waiters.push(check);
        });
      }

      clientFetchPort!.addEventListener("message", (ev: MessageEvent<unknown>) => {
        received.push(ev.data as StreamPortMessage);
        const pending = waiters.splice(0, waiters.length);
        for (const wake of pending) wake();
      });
      clientFetchPort!.start();

      // 1. Live streaming SSE route: chunks must arrive BEFORE the stream closes
      clientFetchPort!.postMessage(
        {
          type: "request",
          id: 1,
          request: {
            url: "/sse/live",
            method: "GET",
            destination: "",
            headers: { accept: "text/event-stream" },
          },
        },
        [],
      );

      const started = await nextMatching((m) => m.id === 1 && m.type === "stream-start");
      expect(started.status).toBe(200);
      expect(started.headers?.["content-type"]).toContain("text/event-stream");

      streamController!.enqueue(encoder.encode("data: first\n\n"));
      const chunk1 = await nextMatching(
        (m) => m.id === 1 && m.type === "stream-chunk" && m.chunk?.includes("first") === true,
      );
      expect(chunk1.chunk).toBe("data: first\n\n");
      // Stream has NOT ended yet
      expect(received.some((m) => m.id === 1 && m.type === "stream-end")).toBe(false);

      streamController!.enqueue(encoder.encode("data: second\n\n"));
      const chunk2 = await nextMatching(
        (m) => m.id === 1 && m.type === "stream-chunk" && m.chunk?.includes("second") === true,
      );
      expect(chunk2.chunk).toBe("data: second\n\n");

      streamController!.close();
      const ended = await nextMatching((m) => m.id === 1 && m.type === "stream-end");
      expect(ended.type).toBe("stream-end");

      // 2. Non-streaming long-poll SSE route stays backwards-compatible
      clientFetchPort!.postMessage(
        {
          type: "request",
          id: 2,
          request: {
            url: "/sse/oneshot",
            method: "GET",
            destination: "",
            headers: { accept: "text/event-stream" },
          },
        },
        [],
      );
      const oneshotChunk = await nextMatching((m) => m.id === 2 && m.type === "stream-chunk");
      expect(oneshotChunk.chunk).toContain("event: block");
      await nextMatching((m) => m.id === 2 && m.type === "stream-end");

      // 3. Cancellation from iframe cancels the underlying ReadableStream
      clientFetchPort!.postMessage(
        {
          type: "request",
          id: 3,
          request: {
            url: "/sse/live",
            method: "GET",
            destination: "",
            headers: { accept: "text/event-stream" },
          },
        },
        [],
      );
      await nextMatching((m) => m.id === 3 && m.type === "stream-start");
      clientFetchPort!.postMessage({ type: "stream-cancel", id: 3 }, []);
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(cancelled).toBe(true);
    } finally {
      clientFetchPort?.close();
      stop();
      server.dispose();
    }
  });
});

describe("srcdoc test runner helpers", () => {
  test("discovers tests, builds isolated srcdoc test HTML, and reports compile failures", async () => {
    const fs = virtualFs({
      src: {
        "math.ts": "export const add = (a: number, b: number) => a + b;\n",
        "math.test.ts": [
          'import { describe, test, expect } from "vitest";',
          'import { add } from "./math";',
          'describe("math", () => {',
          '  test("adds", () => { expect(add(1, 2)).toBe(3); });',
          "});",
          "",
        ].join("\n"),
        "broken.test.ts": 'import { missing } from "./nope";\nconsole.log(missing);\n',
      },
    });
    const server = previewServer({ fs, tests: isTestFile });
    const provider = srcdocTestProvider({ server });
    try {
      expect(provider.matches("src/math.test.ts")).toBe(true);
      expect(provider.matches("src/math.ts")).toBe(false);
      const discovered = await provider.discover(
        "src/math.test.ts",
        fs.read("src/math.test.ts") ?? "",
      );
      expect(discovered.children?.[0]?.name).toBe("math");
      expect(discovered.children?.[0]?.children?.[0]?.name).toBe("adds");

      await server.build();
      const snap = server.snapshot();
      expect(snap).toBeDefined();
      const html = buildSrcdocTestHtml(snap!, "test-run-token", {
        type: "run",
        job: 1,
        file: "/src/math.test.ts",
      });
      expect(html).toContain("__barq__/preview-tests.js");
      expect(html).toContain('"vitest":"__barq__/preview-tests.js"');
      expect(html).toContain("__runSrcdocOrder");
      expect(html).toContain('"/src/math.test.ts"');
      expect(html).toContain("__barq__/src/math.ts");

      // Compile error returns a failed TestNode immediately without needing a browser iframe
      const brokenResult = await provider.run("src/broken.test.ts", {
        signal: new AbortController().signal,
        onUpdate: () => {},
      });
      const failureNode = brokenResult.children?.find((child) => child.status === "failed");
      expect(failureNode?.failure?.message).toContain("./nope");
    } finally {
      provider.dispose();
      server.dispose();
    }
  });
});

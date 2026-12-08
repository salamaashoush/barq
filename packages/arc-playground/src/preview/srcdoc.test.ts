import { describe, expect, test } from "bun:test";
import { virtualFs } from "@barqjs/arc-workbench";

import {
  SRCDOC_SANDBOX,
  buildSrcdocHtml,
  hasCrossOriginPreview,
  rewriteSrcdocSpecifiers,
} from "./srcdoc.ts";
import { previewServer } from "./server.ts";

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

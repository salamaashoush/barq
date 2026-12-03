import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { Glob } from "bun";

import { stripAnsi } from "./ansi.ts";
import { serverProcess } from "./ssr-harness.ts";
import { hydrates } from "./test-arc.ts";

interface TransformResult {
  diagnostics?: CompilerDiag[];
}

interface NativeCompiler {
  transform(code: string, options?: Record<string, unknown>): TransformResult;
}

interface CompilerDiag {
  code: string;
  level: string;
  message: string;
}

const native = createRequire(import.meta.url)("@barqjs/compiler") as NativeCompiler;

describe("@barqjs/arc-terminal SSR and hydration", () => {
  test("Terminal renders cleanly on the server without window/DOM", async () => {
    const { code, html, errors } = await serverProcess(`
      import { renderToString } from "@barqjs/server";
      import { Terminal } from "<arc>";
      export async function page() {
        return renderToString(() => (
          <Terminal label="Build console" flush minHeight={260} />
        ));
      }
    `);
    expect(errors).toBe("");
    expect(code).toBe(0);
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Build console"');
    expect(html).toContain('data-slot="terminal"');
    expect(html).toContain('data-slot="terminal-host"');
    expect(html).toContain("--arc-terminal-min-height: 260px");
  });

  test("Terminal hydrates without mismatches", async () => {
    const result = await hydrates(`
      import { Terminal } from "<arc>";
      export function Page() {
        return <Terminal label="Shell" minHeight="16rem" />;
      }
    `);
    const root = result.container.querySelector('[data-slot="terminal"]');
    expect(root?.getAttribute("aria-label")).toBe("Shell");
    expect(result.container.querySelector('[data-slot="terminal-host"]')).not.toBeNull();
    result.unmount();
  });

  test("stripAnsi strips SGR and CSI sequences cleanly", () => {
    expect(stripAnsi("\x1b[31merror\x1b[0m: \x1b[1;32mok\x1b[0m")).toBe("error: ok");
    expect(stripAnsi("plain text")).toBe("plain text");
  });

  test("every module compiles cleanly under strictCss", () => {
    const root = import.meta.dir;
    const files = [...new Glob("**/*.{ts,tsx}").scanSync({ cwd: root })].filter(
      (path) =>
        !path.includes(".test.") &&
        !path.startsWith("test-") &&
        !path.endsWith("-harness.ts") &&
        !["compile-setup.ts", "register-dom.ts", "test-setup.ts", "wterm-css.d.ts"].includes(path),
    );
    const errors: string[] = [];
    for (const file of files) {
      const full = join(root, file);
      const res = native.transform(readFileSync(full, "utf8"), {
        filename: full,
        strictCss: true,
      });
      for (const diag of res.diagnostics ?? []) {
        if (diag.level === "error") errors.push(`${file}: ${diag.code} ${diag.message}`);
      }
    }
    expect(errors).toEqual([]);
  });
});

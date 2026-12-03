import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { Glob } from "bun";

interface CompilerDiag {
  code: string;
  level: string;
  message: string;
}

interface TransformResult {
  diagnostics?: CompilerDiag[];
}

interface NativeCompiler {
  transform(code: string, options?: Record<string, unknown>): TransformResult;
}

const native = createRequire(import.meta.url)("@barqjs/compiler") as NativeCompiler;

describe("strictCss build gate", () => {
  test("every module compiles cleanly under strictCss", () => {
    const root = import.meta.dir;
    const files = [...new Glob("**/*.{ts,tsx}").scanSync({ cwd: root })]
      .filter(
        (path) =>
          !path.includes(".test.") &&
          !path.startsWith("test-") &&
          !path.endsWith("-harness.ts") &&
          !["compile-setup.ts", "register-dom.ts", "test-setup.ts"].includes(path),
      )
      .toSorted();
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

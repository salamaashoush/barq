import type { Child } from "@barqjs/core";
import { $isCodeNode } from "@lexical/code-core";
import { $getState, $setState, type LexicalNode, createState } from "lexical";

import { CodeBlock } from "@barqjs/arc-code";
import { codeGutter } from "./code-gutter.ts";
import { type EditorExtension, type StoredNode, defineEditorExtension } from "./extension.ts";

export type CodeRunMode = "run" | "predict";

/**
 * Lexical node state on a `code` block: whether readers can run the code
 * directly (`"run"`), or must predict its output first (`"predict"`).
 */
export const codeRunState = createState("run", {
  parse: (value): CodeRunMode | "" => (value === "run" || value === "predict" ? value : ""),
});

/** Reads the runnable mode stored on a code node, or `null` for plain code. */
export function $codeRunOf(node: LexicalNode): CodeRunMode | null {
  return $getState(node, codeRunState) || null;
}

/** Sets or clears the runnable mode on a code node. */
export function $setCodeRun(node: LexicalNode, mode: CodeRunMode | null): void {
  $setState(node, codeRunState, mode ?? "");
}

/** Default languages typically runnable in a browser sandbox. */
export function runnableLanguage(language: string | null | undefined): boolean {
  return (
    language === "python" ||
    language === "py" ||
    language === "javascript" ||
    language === "js" ||
    language === "typescript" ||
    language === "ts" ||
    language === "html"
  );
}

export interface CodeRunSlotProps {
  code: string;
  language: string | undefined;
  mode: CodeRunMode;
  node: StoredNode;
}

export interface CodeRunExtensionOptions {
  /**
   * Renders a runnable code block in `RichTextRenderer`. When omitted,
   * runnable code blocks fall back to `@barqjs/arc-code`'s `<CodeBlock>`.
   */
  renderRunner?: (props: CodeRunSlotProps) => Child;
  /** Predicate controlling which code languages offer the runnable toggle. @default `runnableLanguage` */
  canRun?: (language: string | null | undefined) => boolean;
}

function readStoredCodeText(node: StoredNode): string {
  return (node.children ?? [])
    .map((child) =>
      child.type === "linebreak" ? "\n" : child.type === "tab" ? "\t" : (child.text ?? ""),
    )
    .join("");
}

function storedRunMode(node: StoredNode): CodeRunMode | null {
  const state = node.$ as Record<string, unknown> | undefined;
  const raw = state?.run;
  return raw === "run" || raw === "predict" ? raw : null;
}

/**
 * Runnable code extension: stores `run` / `predict` state on `CodeNode`,
 * exposes a block-menu choice on supported languages, and hands runnable
 * code blocks in `RichTextRenderer` to the host's `renderRunner` slot.
 */
export function codeRunExtension(options: CodeRunExtensionOptions = {}): EditorExtension {
  const allows = options.canRun ?? runnableLanguage;
  return defineEditorExtension({
    name: "arc/code-run",
    blockMenu: [
      {
        id: "code-run",
        label: "Execution",
        $read: (block) => {
          if (!$isCodeNode(block) || !allows(block.getLanguage())) return null;
          return {
            value: $codeRunOf(block) ?? "off",
            options: [
              { value: "off", label: "Static code" },
              { value: "run", label: "Runnable" },
              { value: "predict", label: "Predict before running" },
            ],
          };
        },
        $choose: (block, value) => {
          if (!$isCodeNode(block)) return;
          $setCodeRun(block, value === "run" || value === "predict" ? value : null);
        },
      },
    ],
    render: {
      code: (node, scope) => {
        const code = readStoredCodeText(node);
        const language = typeof node.language === "string" ? node.language : undefined;
        if (scope.editing) {
          return (
            <code
              class={scope.slots.codeBlock}
              spellcheck={false}
              data-language={language}
              data-gutter={codeGutter(code)}
            >
              {code}
            </code>
          );
        }
        const mode = storedRunMode(node);
        if (mode !== null && options.renderRunner !== undefined) {
          return options.renderRunner({ code, language, mode, node });
        }
        return <CodeBlock code={code} language={language} />;
      },
    },
  });
}

import { describe, expect, test } from "bun:test";
import { createRoot } from "@barqjs/core";

import { type LanguageRequests, languageCompletion, plainDoc } from "./language-completion.ts";

interface Sent {
  method: string;
  params: unknown;
}

function fakeClient(answers: Record<string, unknown>, sent: Sent[]): LanguageRequests {
  return {
    open: (uri, text, languageId) =>
      sent.push({ method: "open", params: { uri, text, languageId } }),
    update: (uri, text) => sent.push({ method: "update", params: { uri, text } }),
    close: (uri) => sent.push({ method: "close", params: { uri } }),
    request: async <Result>(method: string, params: object) => {
      sent.push({ method, params });
      return answers[method] as Result;
    },
  };
}

describe("plainDoc", () => {
  test("keeps the words and code of markdown, without its marks", () => {
    expect(
      plainDoc('## format\n\n**Fills** a `template`.\n\n```pact\n(format "{}" [1])\n```'),
    ).toBe('format\n\nFills a template.\n\n(format "{}" [1])');
    expect(plainDoc("| name | type |\n|---|---|\n| a | integer |")).toBe("name  type\na  integer");
  });
});

describe("languageCompletion", () => {
  const uri = "file:///workspace/.console.repl";

  test("keeps the input as a document and maps the server's items, edit and signature", async () => {
    const sent: Sent[] = [];
    const client = fakeClient(
      {
        "textDocument/completion": {
          isIncomplete: false,
          items: [
            {
              label: "format",
              kind: 3,
              detail: "string [*] -> string",
              textEdit: {
                range: { start: { line: 0, character: 1 }, end: { line: 0, character: 3 } },
                newText: "format",
              },
            },
            { label: "let", kind: 14, insertText: "let (($1 $2)) $0", insertTextFormat: 2 },
          ],
        },
        "textDocument/signatureHelp": {
          signatures: [
            {
              label: "(format template vars)",
              parameters: [{ label: "template" }, { label: "vars" }],
            },
          ],
          activeParameter: 1,
        },
        "completionItem/resolve": {
          label: "format",
          documentation: { kind: "markdown", value: "**Fills** in." },
        },
      },
      sent,
    );
    await createRoot(async (dispose) => {
      const complete = languageCompletion(client, { uri, languageId: "pact" });
      const answer = await complete("(fo", 3, false);
      expect(answer?.from).toBe(1);
      expect(answer?.items.map((item) => [item.label, item.kind, item.insert])).toEqual([
        ["format", "function", "format"],
        ["let", "keyword", "let (( )) "],
      ]);
      expect(answer?.signature).toEqual({
        label: "(format template vars)",
        active: [17, 21],
        doc: undefined,
      });
      const doc = answer?.items[0]?.doc;
      expect(typeof doc === "function" ? await doc() : doc).toBe("Fills in.");
      await complete("(for", 4, true);
      dispose();
    });
    expect(sent.map((one) => one.method)).toEqual([
      "open",
      "textDocument/completion",
      "textDocument/signatureHelp",
      "completionItem/resolve",
      "update",
      "textDocument/completion",
      "textDocument/signatureHelp",
      "close",
    ]);
    expect(sent[1]?.params).toEqual({
      textDocument: { uri },
      position: { line: 0, character: 3 },
      context: { triggerKind: 3 },
    });
  });
});

import { afterEach, describe, expect, test } from "bun:test";
import { ariaViolations, render, screen, user } from "@barqjs/testing";

import { settle } from "./test-arc.ts";
import { Repl, type ReplOutput } from "./repl.tsx";
import {
  type ReplCommand,
  type ReplComplete,
  type ReplSuggestion,
  rankSuggestions,
} from "./repl-completion.tsx";
import { stripAnsi } from "./console-log.tsx";

function field(): HTMLTextAreaElement {
  return screen.getByRole<HTMLTextAreaElement>("combobox", { name: "Code to run" });
}

function typeIn(text: string, caret = text.length): void {
  const input = field();
  input.focus();
  input.value = text;
  input.setSelectionRange(caret, caret);
  input.dispatchEvent(new InputEvent("input", { bubbles: true }));
}

function outputs(): string[] {
  return [...document.querySelectorAll('[data-slot="repl-output"]')].map(
    (one) => `${one.getAttribute("data-kind")}:${stripAnsi(one.textContent ?? "")}`,
  );
}

function suggestions(): string[] {
  return screen
    .queryAllByRole("option")
    .map((one) => one.querySelector("[data-slot=repl-suggestion-label]")?.textContent ?? "");
}

async function flushRun(): Promise<void> {
  for (let round = 0; round < 4; round++) await settle();
}

afterEach(() => localStorage.clear());

const BUILTINS: readonly ReplSuggestion[] = [
  { label: "format", kind: "function", detail: "string [*] -> string", doc: "Formats a template." },
  { label: "fold", kind: "function", detail: "(a b -> a) a [b] -> a" },
  { label: "let", kind: "keyword" },
];

const complete: ReplComplete = (text, caret) => {
  const from = text.slice(0, caret).search(/[\w-]*$/);
  const call = /\((\w+)\s[^()]*$/.exec(text.slice(0, caret));
  return {
    from,
    items: BUILTINS,
    signature:
      call?.[1] === "format"
        ? { label: "(format template:string vars:[*])", active: [8, 23], doc: "Fills in {}." }
        : undefined,
  };
};

describe("rankSuggestions", () => {
  test("keeps what matches the typed word, best first, and the order for none", () => {
    expect(rankSuggestions(BUILTINS, "fo").map((one) => one.label)).toEqual(["format", "fold"]);
    expect(rankSuggestions(BUILTINS, "fd").map((one) => one.label)).toEqual(["fold"]);
    expect(rankSuggestions(BUILTINS, "").map((one) => one.label)).toEqual([
      "format",
      "fold",
      "let",
    ]);
    expect(rankSuggestions(BUILTINS, "zz")).toEqual([]);
  });
});

describe("Repl commands", () => {
  const describeModule: ReplCommand = {
    name: ":describe",
    usage: ":describe <module>",
    summary: "Show a module's functions",
    doc: "Example: :describe coin",
    args: () => [
      { label: "coin", kind: "module" },
      { label: "ns", kind: "module" },
    ],
    run: (args): ReplOutput => ({ kind: "info", text: `module ${args}` }),
  };

  test("a command runs itself with its arguments and never reaches onSubmit", async () => {
    const submitted: string[] = [];
    render(() => (
      <Repl
        commands={[describeModule]}
        onSubmit={(text) => {
          submitted.push(text);
          return { kind: "result", text };
        }}
      />
    ));
    typeIn(":describe   coin ");
    await user.keyboard("{Enter}");
    await flushRun();
    expect(outputs()).toEqual(["info:Note: module coin"]);
    expect(submitted).toEqual([]);
  });

  test(":help lists the built-in commands and the app's, and :help <name> explains one", async () => {
    render(() => <Repl commands={[describeModule]} onSubmit={() => undefined} />);
    typeIn(":help");
    await user.keyboard("{Enter}");
    await flushRun();
    const listed = outputs()[0] ?? "";
    expect(listed).toContain(":help [command]");
    expect(listed).toContain(":clear");
    expect(listed).toContain(":describe <module>  Show a module's functions");
    typeIn(":help describe");
    await user.keyboard("{Enter}");
    await flushRun();
    expect(outputs()[1]).toBe(
      "info:Note: :describe <module>\nShow a module's functions\n\nExample: :describe coin",
    );
  });

  test("an unknown command is an error naming :help, and :clear empties the transcript", async () => {
    render(() => <Repl commands={[]} onSubmit={() => ({ kind: "result", text: "ran" })} />);
    typeIn(":cls");
    await user.keyboard("{Enter}");
    await flushRun();
    expect(outputs()).toEqual(["error:Error: Unknown command :cls. :help lists the commands."]);
    typeIn(":clear");
    await user.keyboard("{Enter}");
    await flushRun();
    expect(outputs()).toEqual([]);
  });

  test("starters run as typed, and the context strip sits over the transcript", async () => {
    render(() => (
      <Repl
        starters={["1 + 1", ":help"]}
        commands={[]}
        context={<span>local, chain 0</span>}
        onSubmit={(text) => ({ kind: "result", text: `= ${text}` })}
      />
    ));
    expect(screen.getByText("local, chain 0").closest("[data-slot=repl-context]")).not.toBeNull();
    const group = screen.getByRole("group", { name: "Try one" });
    await user.click(screen.getByRole("button", { name: "1 + 1" }));
    await flushRun();
    expect(outputs()).toEqual(["result:= 1 + 1"]);
    expect(group.isConnected).toBe(false);
  });
});

describe("Repl completion", () => {
  test("typing a word offers what matches, Enter inserts the highlighted one", async () => {
    render(() => <Repl complete={complete} onSubmit={() => undefined} />);
    typeIn("(fo");
    await flushRun();
    expect(field().getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("listbox", { name: "Suggestions" })).toBeDefined();
    expect(suggestions()).toEqual(["format", "fold"]);
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Enter}");
    await flushRun();
    expect(field().value).toBe("(fold");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  test("a command's name and then its argument complete from the commands", async () => {
    const commands: ReplCommand[] = [
      {
        name: ":load",
        usage: ":load <file>",
        summary: "Run a file",
        args: () => [{ label: "token.repl", kind: "file" }],
        run: () => undefined,
      },
    ];
    render(() => <Repl commands={commands} onSubmit={() => undefined} />);
    typeIn(":lo");
    await flushRun();
    expect(suggestions()).toEqual([":load"]);
    await user.keyboard("{Tab}");
    await flushRun();
    expect(field().value).toBe(":load ");
    expect(suggestions()).toEqual(["token.repl"]);
  });

  test("Enter runs a command typed in full, though its suggestion would add a space; Tab accepts it", async () => {
    const ran: string[] = [];
    const commands: ReplCommand[] = [
      {
        name: ":ledger",
        usage: ":ledger [contract]",
        summary: "Show the ledger",
        args: () => [{ label: "counter", kind: "value" }],
        run: (args) => {
          ran.push(`:ledger(${args})`);
        },
      },
    ];
    render(() => <Repl commands={commands} onSubmit={() => undefined} />);
    typeIn(":ledger");
    await flushRun();
    expect(suggestions()).toEqual([":ledger"]);
    await user.keyboard("{Enter}");
    await flushRun();
    expect(ran).toEqual([":ledger()"]);
    expect(field().value).toBe("");

    typeIn(":ledger");
    await flushRun();
    await user.keyboard("{Tab}");
    await flushRun();
    expect(field().value).toBe(":ledger ");
    expect(ran).toEqual([":ledger()"]);
  });

  test("a command's args are told which argument is typed and the ones before it", async () => {
    const asked: string[] = [];
    const commands: ReplCommand[] = [
      {
        name: ":codegen",
        usage: ":codegen <lang> [contract]",
        summary: "Write bindings",
        args: (prefix, argument) => {
          asked.push(`${String(argument.index)}:${argument.previous.join(",")}:${prefix}`);
          return argument.index === 0
            ? [{ label: "rust", kind: "value" }]
            : [{ label: `counter.${argument.previous[0] ?? ""}`, kind: "file" }];
        },
        run: () => undefined,
      },
    ];
    render(() => <Repl commands={commands} onSubmit={() => undefined} />);
    typeIn(":codegen ru");
    await flushRun();
    expect(suggestions()).toEqual(["rust"]);
    expect(asked.at(-1)).toBe("0::ru");
    await user.keyboard("{Tab}");
    await flushRun();
    expect(field().value).toBe(":codegen rust");
    typeIn(":codegen rust  co");
    await flushRun();
    expect(suggestions()).toEqual(["counter.rust"]);
    expect(asked.at(-1)).toBe("1:rust:co");
  });

  test("the call the caret is in shows its signature while no list is open", async () => {
    render(() => <Repl complete={complete} onSubmit={() => undefined} />);
    typeIn('(format "{}" ');
    await flushRun();
    const hint = document.querySelector("[data-slot=repl-signature]");
    expect(hint?.textContent).toBe("(format template:string vars:[*])Fills in {}.");
    expect(document.querySelector("[data-slot=repl-signature] span span")?.textContent).toBe(
      "template:string",
    );
  });

  test("Escape closes the list and keeps the panel's own Escape from firing", async () => {
    let escaped = 0;
    render(() => (
      <div
        onKeyDown={(event: KeyboardEvent) => {
          if (event.key === "Escape") escaped += 1;
        }}
      >
        <Repl complete={complete} onSubmit={() => undefined} />
      </div>
    ));
    typeIn("(fo");
    await flushRun();
    await user.keyboard("{Escape}");
    await flushRun();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(escaped).toBe(0);
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("closePairs closes what is opened, steps over the closer, and Backspace takes both", async () => {
    render(() => (
      <Repl closePairs={{ "(": ")", '"': '"' }} complete={complete} onSubmit={() => undefined} />
    ));
    typeIn("");
    await user.keyboard("(");
    expect(field().value).toBe("()");
    expect(field().selectionStart).toBe(1);
    await user.keyboard(")");
    expect(field().value).toBe("()");
    expect(field().selectionStart).toBe(2);
    field().setSelectionRange(1, 1);
    await user.keyboard("{Backspace}");
    expect(field().value).toBe("");
  });

  test("a member separator offers what follows it as it is typed", async () => {
    const members: ReplComplete = (text, caret) => ({
      from: caret - (/[\w-]*$/.exec(text.slice(0, caret))?.[0].length ?? 0),
      items: text.slice(0, caret).endsWith("coin.")
        ? [{ label: "transfer", kind: "function" }]
        : [],
    });
    render(() => <Repl complete={members} onSubmit={() => undefined} />);
    typeIn("(coin");
    await flushRun();
    expect(screen.queryByRole("listbox")).toBeNull();
    typeIn("(coin.");
    await flushRun();
    expect(suggestions()).toEqual(["transfer"]);
  });
});

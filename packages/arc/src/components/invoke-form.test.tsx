import { afterEach, describe, expect, test } from "bun:test";
import { createSignal, flush } from "@barqjs/core";
import { ariaViolations, render, screen, tick, user, within } from "@barqjs/testing";

import { hydrates } from "../test-arc.ts";
import {
  type CallableSignature,
  type InvokeArguments,
  InvokeForm,
  type InvokeOutcome,
} from "./invoke-form.tsx";

const KEYSET = {
  type: "object",
  title: "keyset",
  properties: {
    keys: { type: "array", items: { type: "string" } },
    pred: { type: "string", enum: ["keys-all", "keys-any", "keys-2"] },
  },
  required: ["keys", "pred"],
};

const TRANSFER: CallableSignature = {
  id: "coin.transfer-create",
  name: "transfer-create",
  kind: "write",
  doc: "Transfer to an account, creating it first",
  params: [
    { name: "receiver", schema: { type: "string" }, type: "string" },
    { name: "guard", schema: KEYSET, type: "guard" },
    { name: "amount", schema: { type: "number" }, type: "decimal" },
    { name: "times", schema: { type: "integer" }, type: "integer", inferred: true },
    {
      name: "memo",
      schema: { type: "object", properties: { note: { type: "string" } }, required: ["note"] },
      type: "object{memo}",
    },
    { name: "tags", schema: { type: "array", items: { type: "string" } }, type: "[string]" },
  ],
};

afterEach(() => localStorage.clear());

async function settle(): Promise<void> {
  flush();
  await tick();
  flush();
}

function input(name: string): HTMLInputElement {
  const param = [...document.querySelectorAll<HTMLElement>('[data-slot="invoke-form-param"]')].find(
    (one) => one.querySelector('[data-slot="schema-value-field"]')?.textContent?.startsWith(name),
  );
  return param?.querySelector("input, textarea") as HTMLInputElement;
}

describe("InvokeForm", () => {
  test("fields from each parameter's schema, checked before the call, sent as built", async () => {
    const calls: [string, InvokeArguments][] = [];
    render(() => (
      <InvokeForm
        signature={TRANSFER}
        modes={[
          { id: "simulate", label: "Simulate" },
          { id: "send", label: "Send", tone: "primary" },
        ]}
        sources={(param) =>
          param.name === "guard"
            ? [{ label: "alice's keyset", value: { keys: ["ab12"], pred: "keys-all" } }]
            : param.name === "receiver"
              ? [{ label: "alice", value: "k:ab12" }]
              : []
        }
        invoke={(mode, args) => {
          calls.push([mode, args]);
          return Promise.resolve({ ok: true });
        }}
      />
    ));
    await settle();
    expect(screen.getByRole("form", { name: "transfer-create" })).toBeDefined();
    expect(document.querySelector('[data-slot="invoke-form-head"]')?.textContent).toContain(
      "Write",
    );

    await user.click(screen.getByRole("button", { name: "Options for receiver" }));
    await user.click(await screen.findByRole("menuitem", { name: "Fill with alice" }));
    await user.click(screen.getByRole("button", { name: "Options for guard" }));
    await user.click(await screen.findByRole("menuitem", { name: "Fill with alice's keyset" }));
    await settle();
    expect(input("receiver").value).toBe("k:ab12");

    await user.type(input("amount"), "1.5x");
    await user.type(input("times"), "2.5");
    await user.click(screen.getByRole("button", { name: "Simulate" }));
    await settle();
    expect(calls).toEqual([]);
    expect(document.body.textContent).toContain("Write a number such as 1.5");
    expect(document.body.textContent?.split("Write a whole number")).toHaveLength(2);

    await user.clear(input("amount"));
    await user.type(input("amount"), "1.50");
    await user.clear(input("times"));
    await user.type(input("times"), "3");
    await user.type(input("memo"), "rent");
    await user.click(screen.getByRole("button", { name: "Simulate" }));
    await settle();
    expect(calls).toEqual([
      [
        "simulate",
        {
          receiver: { value: "k:ab12" },
          guard: { value: { keys: ["ab12"], pred: "keys-all" } },
          amount: { value: "1.50" },
          times: { value: "3" },
          memo: { value: { note: "rent" } },
          tags: { value: [] },
        },
      ],
    ]);
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("a field written as code, the other modes behind the arrow, and the result as a value", async () => {
    const calls: [string, InvokeArguments][] = [];
    const shown: string[] = [];
    const outcome: InvokeOutcome = {
      ok: true,
      title: "Read",
      cost: "12 gas",
      entry: "run-1",
      value: {
        kind: "object",
        entries: [{ key: "balance", value: { kind: "decimal", value: "10.0" } }],
      },
      facts: [{ id: "key", term: "Request key", details: "abc" }],
    };
    render(() => (
      <InvokeForm
        signature={{
          id: "coin.details",
          name: "details",
          kind: "read",
          params: [{ name: "account", schema: { type: "string" } }],
        }}
        modes={[
          { id: "read", label: "Read" },
          { id: "send", label: "Send" },
        ]}
        raw={{ label: "a Pact expression" }}
        invoke={(mode, args) => {
          calls.push([mode, args]);
          return Promise.resolve(outcome);
        }}
        onShowEntry={(entry) => shown.push(entry)}
      />
    ));
    await settle();
    await user.click(screen.getByRole("button", { name: "Options for account" }));
    await user.click(await screen.findByRole("menuitem", { name: "Write as a Pact expression" }));
    await settle();
    await user.type(input("account"), '(read-msg "a")');
    await user.click(screen.getByRole("button", { name: "Other ways to run it" }));
    await user.click(await screen.findByRole("menuitem", { name: "Send" }));
    await settle();
    expect(calls).toEqual([["send", { account: { raw: '(read-msg "a")' } }]]);
    const result = screen.getByRole("region", { name: "Result" });
    expect(result.textContent).toContain("Read");
    expect(result.textContent).toContain("12 gas");
    expect(within(result).getAllByRole("row")[0]?.textContent).toContain("1 field");
    expect(result.textContent).toContain("balance:10.0");
    expect(result.textContent).toContain("Request key");
    await user.click(within(result).getByRole("button", { name: "Show in the run log" }));
    expect(shown).toEqual(["run-1"]);
  });

  test("what the engine refused is shown on its part, and the last arguments come back", async () => {
    const signature: CallableSignature = {
      id: "coin.create-account",
      name: "create-account",
      kind: "write",
      params: [
        { name: "account", schema: { type: "string" } },
        { name: "guard", schema: KEYSET },
      ],
    };
    function form() {
      return (
        <InvokeForm
          signature={signature}
          modes={[{ id: "send", label: "Send", tone: "primary" }]}
          history="test"
          invoke={() =>
            Promise.resolve({
              ok: false,
              error: "Keyset failure",
              errors: { "guard.keys.0": "Not a public key" },
            })
          }
        />
      );
    }
    const first = render(form);
    await settle();
    await user.type(input("account"), "bob");
    await user.click(screen.getByRole("button", { name: /Add/ }));
    await settle();
    await user.type(
      document.querySelector<HTMLInputElement>(
        '[data-slot="schema-value-list"] input',
      ) as HTMLInputElement,
      "zz",
    );
    await user.click(screen.getByRole("button", { name: "Send" }));
    await settle();
    expect(screen.getByRole("region", { name: "Result" }).textContent).toContain("Send: failed");
    expect(document.body.textContent).toContain("Keyset failure");
    expect(document.body.textContent).toContain("Not a public key");
    first.unmount();
    render(form);
    await settle();
    expect(input("account").value).toBe("bob");
  });

  test("actions given only sometimes draw no strip at the head while they are absent", async () => {
    const [watching, setWatching] = createSignal(false);
    render(() => (
      <InvokeForm
        signature={{ id: "coin.details", name: "details", kind: "read", params: [] }}
        modes={[{ id: "read", label: "Read" }]}
        invoke={() => Promise.resolve({ ok: true })}
        actions={watching() ? <button type="button">Watch</button> : undefined}
      />
    ));
    await settle();
    const head = document.querySelector('[data-slot="invoke-form-head"]') as HTMLElement;
    expect(head.children.length).toBe(3);

    setWatching(true);
    await settle();
    expect(head.children.length).toBe(4);
    expect(head.lastElementChild?.textContent).toBe("Watch");
  });

  test("actions given conditionally are hydrated in place", async () => {
    const result = await hydrates(`
      import { InvokeForm } from "<arc>";
      export function Page() {
        return (
          <InvokeForm
            signature={{ id: "coin.details", name: "details", kind: "read", params: [] }}
            modes={[{ id: "read", label: "Read" }]}
            invoke={() => Promise.resolve({ ok: true })}
            actions={true ? <button type="button">Watch</button> : undefined}
          />
        );
      }
    `);
    const head = result.container.querySelector('[data-slot="invoke-form-head"]');
    expect(head?.lastElementChild?.textContent).toBe("Watch");
    result.unmount();
  });
});

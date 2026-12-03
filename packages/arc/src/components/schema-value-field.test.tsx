import { describe, expect, test } from "bun:test";
import { createSignal, flush } from "@barqjs/core";
import { ariaViolations, render, screen, tick, user } from "@barqjs/testing";

import type { JsonSchema } from "./json-schema.tsx";
import { type SchemaValue, SchemaValueField, schemaValueDefault } from "./schema-value-field.tsx";

async function settle(): Promise<void> {
  flush();
  await tick();
  flush();
}

const account: JsonSchema = {
  type: "object",
  title: "account",
  properties: {
    name: { type: "string" },
    balance: { type: "number" },
    active: { type: "boolean" },
    guard: {
      type: "object",
      properties: {
        keys: { type: "array", items: { type: "string" } },
        pred: { type: "string", enum: ["keys-all", "keys-any", "keys-2"] },
      },
      required: ["keys", "pred"],
    },
    note: { type: "string" },
  },
  required: ["name", "balance", "active", "guard"],
};

interface HeldProps {
  schema: JsonSchema;
  start?: SchemaValue;
  seen: SchemaValue[];
}

interface Keys {
  keys: string[];
}

/** A held value's keyset. */
interface WithKeys {
  guard: Keys;
}

function Held(props: HeldProps) {
  const [value, setValue] = createSignal<SchemaValue>(
    props.start ?? schemaValueDefault(props.schema),
  );
  return (
    <SchemaValueField
      label="Account"
      schema={props.schema}
      value={value()}
      onChange={(next) => {
        setValue(next);
        props.seen.push(next);
      }}
    />
  );
}

describe("SchemaValueField", () => {
  test("starts from the schema's shape, required fields only", () => {
    expect(schemaValueDefault(account)).toEqual({
      name: "",
      balance: "",
      active: false,
      guard: { keys: [], pred: "keys-all" },
    });
  });

  test("builds an object field by field, numbers held as the text typed", async () => {
    const seen: SchemaValue[] = [];
    render(() => <Held schema={account} seen={seen} />);
    await settle();
    expect(screen.getByRole("group", { name: "Account" })).toBeTruthy();
    await user.type(screen.getByRole("textbox", { name: "name" }), "carol");
    await user.type(screen.getByRole("textbox", { name: "balance" }), "0.1");
    await user.click(screen.getByRole("switch", { name: "active" }));
    await user.click(screen.getByRole("button", { name: "keys-any" }));
    await settle();
    expect(seen.at(-1)).toEqual({
      name: "carol",
      balance: "0.1",
      active: true,
      guard: { keys: [], pred: "keys-any" },
    });
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("adds, moves and removes a list's items, focus staying on the moved item", async () => {
    const seen: SchemaValue[] = [];
    render(() => (
      <Held
        schema={account}
        seen={seen}
        start={{ name: "", balance: "", active: false, guard: { keys: ["a"], pred: "keys-all" } }}
      />
    ));
    await settle();
    await user.click(screen.getByRole("button", { name: "Add item" }));
    await settle();
    const second = screen.getByRole("textbox", { name: "Item 2" });
    expect(document.activeElement).toBe(second);
    await user.type(second, "b");
    await settle();

    const up = screen.getByRole("button", { name: "Move Item 2 up" });
    await user.click(up);
    await settle();
    await tick();
    expect((seen.at(-1) as unknown as WithKeys).guard.keys).toEqual(["b", "a"]);
    // At the top its up button is disabled, so focus takes the way back down.
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Move Item 1 down");
    expect(screen.getByRole("button", { name: "Move Item 1 up" }).hasAttribute("disabled")).toBe(
      true,
    );

    await user.click(screen.getByRole("button", { name: "Remove Item 2" }));
    await settle();
    expect((seen.at(-1) as unknown as WithKeys).guard.keys).toEqual(["b"]);
  });

  test("an optional field is added and removed, and leaves the value when gone", async () => {
    const seen: SchemaValue[] = [];
    render(() => <Held schema={account} seen={seen} />);
    await settle();
    expect(screen.queryByRole("textbox", { name: "note" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Add note" }));
    await settle();
    await user.type(screen.getByRole("textbox", { name: "note" }), "hi");
    await settle();
    expect((seen.at(-1) as Record<string, SchemaValue>)["note"]).toBe("hi");
    await user.click(screen.getByRole("button", { name: "Remove note" }));
    await settle();
    expect("note" in (seen.at(-1) as Record<string, SchemaValue>)).toBe(false);
  });

  test("marks the part a server refused, by its path", async () => {
    render(() => (
      <SchemaValueField
        label="Account"
        schema={account}
        defaultValue={schemaValueDefault(account)}
        partErrors={{ balance: "not a decimal" }}
      />
    ));
    await settle();
    const balance = screen.getByRole("textbox", { name: "balance" });
    expect(balance.getAttribute("aria-invalid")).toBe("true");
    expect(
      document.getElementById(balance.getAttribute("aria-describedby") ?? "")?.textContent,
    ).toBe("not a decimal");
  });

  test("a new object item takes focus at its first control", async () => {
    const seen: SchemaValue[] = [];
    render(() => (
      <Held schema={{ type: "array", items: account.properties?.["guard"] ?? {} }} seen={seen} />
    ));
    await settle();
    await user.click(screen.getByRole("button", { name: "Add item" }));
    await settle();
    await tick();
    expect(seen.at(-1)).toEqual([{ keys: [], pred: "keys-all" }]);
    // A keyset item has no field until a key is added: the item itself takes focus.
    const item = document.activeElement;
    expect(item?.getAttribute("role")).toBe("group");
    expect(document.getElementById(item?.getAttribute("aria-labelledby") ?? "")?.textContent).toBe(
      "Item 1",
    );
  });

  test("a leaf of no known type is text, and a lone leaf is named by the field", async () => {
    const seen: SchemaValue[] = [];
    render(() => <Held schema={{}} seen={seen} />);
    await settle();
    await user.type(screen.getByRole("textbox", { name: "Account" }), "[1]");
    await settle();
    expect(seen.at(-1)).toBe("[1]");
  });
});

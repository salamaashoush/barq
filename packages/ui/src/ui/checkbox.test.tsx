import { afterEach, describe, expect, test } from "bun:test";
import { createSignal, flush } from "@barqjs/core";
import { collectCss } from "@barqjs/css";
import {
  accessibleName,
  cleanup,
  expectNoAriaViolations,
  render,
  screen,
  user,
} from "@barqjs/testing";

import { rulesFor } from "../test-rules.ts";
import { Checkbox } from "./checkbox.tsx";
import { Field, FieldLabel, FieldTitle } from "./field.tsx";
import { Label } from "./label.tsx";

afterEach(cleanup);

function slot(name: string): HTMLElement {
  return document.querySelector(
    `label[data-slot="${name}"], span[data-slot="${name}"]`,
  ) as HTMLElement;
}

describe("Checkbox", () => {
  test("its tick follows its own state, not a selected row it sits in", () => {
    render(() => (
      <div data-selected="">
        <Checkbox aria-label="Select the row" />
      </div>
    ));
    const indicator = slot("checkbox-indicator");
    const sheet = collectCss();
    const shown = [...indicator.classList].filter((name) =>
      sheet.includes(`.${name}{display:grid}`),
    );
    expect(shown.length).toBeGreaterThan(0);
    for (const name of shown) {
      for (const rule of sheet.split("}").filter((one) => one.includes(`.${name}{`))) {
        expect(rule).toMatch(/\] > \.|\]>\./);
      }
    }
  });

  test("the box and its indicator say checked or unchecked", async () => {
    render(() => <Checkbox aria-label="Accept" />);
    expect(slot("checkbox").getAttribute("data-state")).toBe("unchecked");
    expect(slot("checkbox-indicator").getAttribute("data-state")).toBe("unchecked");
    await user.click(screen.getByRole("checkbox"));
    flush();
    expect(slot("checkbox").getAttribute("data-state")).toBe("checked");
    expect(slot("checkbox-indicator").getAttribute("data-state")).toBe("checked");
  });

  test("defaultChecked starts it ticked and onCheckedChange hears it cleared", async () => {
    const seen: boolean[] = [];
    render(() => (
      <Checkbox aria-label="Accept" defaultChecked onCheckedChange={(on) => seen.push(on)} />
    ));
    const box = screen.getByRole<HTMLInputElement>("checkbox");
    expect(box.checked).toBe(true);
    await user.click(box);
    flush();
    expect(seen).toEqual([false]);
  });

  test("checked is the owner's to change, and may be indeterminate", async () => {
    const [value, setValue] = createSignal<boolean | "indeterminate">("indeterminate");
    const asked: boolean[] = [];
    render(() => (
      <Checkbox aria-label="All" checked={value()} onCheckedChange={(next) => asked.push(next)} />
    ));
    const box = screen.getByRole<HTMLInputElement>("checkbox");
    expect(slot("checkbox").getAttribute("data-state")).toBe("indeterminate");
    expect(slot("checkbox-indicator").getAttribute("data-state")).toBe("indeterminate");
    expect(box.indeterminate).toBe(true);
    // A dash rather than a tick.
    expect(slot("checkbox-indicator").querySelector("path")?.getAttribute("d")).toBe("M5 12h14");

    await user.click(box);
    flush();
    expect(asked).toEqual([true]);
    expect(slot("checkbox").getAttribute("data-state")).toBe("indeterminate");

    setValue(true);
    flush();
    expect(slot("checkbox").getAttribute("data-state")).toBe("checked");
    expect(box.indeterminate).toBe(false);
  });

  test("disabled reaches the input and marks the box and its indicator", () => {
    render(() => <Checkbox aria-label="Accept" disabled />);
    const box = screen.getByRole<HTMLInputElement>("checkbox");
    expect(box.disabled).toBe(true);
    expect(slot("checkbox").getAttribute("data-disabled")).toBe("");
    expect(slot("checkbox-indicator").getAttribute("data-disabled")).toBe("");
  });

  test("required reaches the input", () => {
    render(() => <Checkbox aria-label="Terms" required />);
    const box = screen.getByRole<HTMLInputElement>("checkbox");
    expect(box.required).toBe(true);
  });
});

describe("Checkbox, as the bare control upstream renders", () => {
  function box(): HTMLInputElement {
    return screen.getByRole<HTMLInputElement>("checkbox");
  }

  test("it renders no label of its own", () => {
    render(() => <Checkbox aria-label="Accept" />);
    expect(slot("checkbox").tagName).toBe("SPAN");
    expect(document.querySelectorAll("label")).toHaveLength(0);
    expect(slot("checkbox").contains(slot("checkbox-indicator"))).toBe(true);
  });

  test("a press on the box toggles it once and takes focus", async () => {
    const seen: boolean[] = [];
    render(() => <Checkbox aria-label="Accept" onCheckedChange={(on) => seen.push(on)} />);
    await user.click(slot("checkbox"));
    flush();
    expect(seen).toEqual([true]);
    expect(box().checked).toBe(true);
    expect(document.activeElement).toBe(box());
  });

  test("a Label beside it names it and toggles it", async () => {
    const seen: boolean[] = [];
    const { container } = render(() => (
      <>
        <Checkbox id="terms" onCheckedChange={(on) => seen.push(on)} />
        <Label for="terms">Accept the terms</Label>
      </>
    ));
    expect(accessibleName(box())).toBe("Accept the terms");
    expect(container.querySelectorAll("label")).toHaveLength(1);
    await user.click(container.querySelector("label") as HTMLElement);
    flush();
    expect(seen).toEqual([true]);
    expectNoAriaViolations(container);
  });

  test("inside a FieldLabel it nests no label, and a press anywhere toggles once", async () => {
    const seen: boolean[] = [];
    const { container } = render(() => (
      <FieldLabel>
        <Field orientation="horizontal">
          <Checkbox onCheckedChange={(on) => seen.push(on)} />
          <FieldTitle>Accept the terms</FieldTitle>
        </Field>
      </FieldLabel>
    ));
    expect(container.querySelectorAll("label")).toHaveLength(1);
    expect(container.querySelectorAll("label label")).toHaveLength(0);
    expect(accessibleName(box())).toBe("Accept the terms");
    expectNoAriaViolations(container);

    await user.click(slot("checkbox"));
    flush();
    expect(seen).toEqual([true]);

    await user.click(container.querySelector('[data-slot="field-title"]') as HTMLElement);
    flush();
    expect(seen).toEqual([true, false]);
  });
});

describe("Checkbox, required as shadcn means it", () => {
  test("a required box blocks the submit until it is checked", () => {
    render(() => (
      <form data-testid="form">
        <Checkbox aria-label="Terms" name="terms" required />
      </form>
    ));
    const form = screen.getByTestId<HTMLFormElement>("form");
    const box = screen.getByRole<HTMLInputElement>("checkbox");
    expect(form.checkValidity()).toBe(false);

    user.click(box);
    flush();

    expect(form.checkValidity()).toBe(true);
  });

  test("a validation behaviour the caller chose is kept", () => {
    render(() => (
      <form data-testid="form">
        <Checkbox aria-label="Terms" required validationBehavior="aria" />
      </form>
    ));
    const box = screen.getByRole<HTMLInputElement>("checkbox");
    expect(box.required).toBe(false);
    expect(box.getAttribute("aria-required")).toBe("true");
    expect(screen.getByTestId<HTMLFormElement>("form").checkValidity()).toBe(true);
  });

  test("isRequired keeps the aria behaviour", () => {
    render(() => <Checkbox aria-label="Terms" isRequired />);
    const box = screen.getByRole<HTMLInputElement>("checkbox");
    expect(box.required).toBe(false);
    expect(box.getAttribute("aria-required")).toBe("true");
  });

  test("field disabled and focus-suppression rules target real field data-slot markers", () => {
    render(() => (
      <Field>
        <FieldLabel>
          <Checkbox aria-label="Accept" />
        </FieldLabel>
      </Field>
    ));
    const rules = rulesFor(slot("checkbox").className);
    expect(rules).toContain('[data-slot="field"]');
    expect(rules).toContain('[data-slot="field-label"]');
    expect(rules).not.toContain(".group\\/field");
    expect(rules).not.toContain(".group\\/field-label");
  });

  test("the native checkbox input overlays the control cleanly and scales its radius", () => {
    render(() => <Checkbox aria-label="Accept" />);
    const input = screen.getByRole<HTMLInputElement>("checkbox");
    expect(input.style.clipPath).toBe("");
    const inputRules = rulesFor(input.className);
    expect(inputRules).toContain("position: absolute");
    expect(inputRules).toContain("z-index: 1");
    expect(inputRules).toContain("width: 100%");
    expect(inputRules).toContain("height: 100%");

    const boxRules = rulesFor(slot("checkbox").className);
    expect(boxRules).toContain("min(calc(var(--radius) * 0.45), 6px)");
    expect(boxRules).toContain("color-mix(in oklab, var(--foreground) 40%, transparent)");
    expect(boxRules).toContain("background-color: var(--muted)");
    expect(boxRules).toContain("border-top-color: var(--border)");
    expect(boxRules).toContain("color-mix(in oklab, var(--foreground) 35%, transparent)");
  });
});

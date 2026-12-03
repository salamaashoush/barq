import { describe, expect, test } from "bun:test";
import { render, screen, user } from "@barqjs/testing";

import { rulesFor } from "../test-rules.ts";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  inputGroupButtonVariants,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "./input-group.tsx";

function slot(name: string): HTMLElement {
  const found = document.querySelector(`[data-slot="${name}"]`);
  if (found === null) throw new Error(`no [data-slot="${name}"]`);
  return found as HTMLElement;
}

describe("InputGroup", () => {
  test("the control keeps its own role and the group wraps it", () => {
    render(() => (
      <InputGroup>
        <InputGroupAddon>@</InputGroupAddon>
        <InputGroupInput aria-label="Handle" />
      </InputGroup>
    ));
    expect(screen.getByRole("textbox", { name: "Handle" })).toBeTruthy();
    expect(slot("input-group").getAttribute("role")).toBe("group");
  });

  test("the control is marked so the group's ring can find it", () => {
    render(() => <InputGroupInput aria-label="Handle" />);
    const control = slot("input-group-control");
    expect(control.tagName).toBe("INPUT");
    // The `<Input>`'s own slot would have made `:has([data-slot=input-group-control])`
    // match nothing, and the group would never have shown focus.
    expect(document.querySelector('[data-slot="input"]')).toBeNull();
  });

  test("the ring is the group's, keyed off the control's focus", () => {
    render(() => (
      <InputGroup>
        <InputGroupInput aria-label="Handle" />
      </InputGroup>
    ));
    const rules = rulesFor(slot("input-group").className);
    expect(rules).toContain(':has(:is([data-slot="input-group-control"]:focus-visible))');
  });

  test("the control draws no border of its own", () => {
    render(() => <InputGroupInput aria-label="Handle" />);
    const classes = slot("input-group-control").className.split(" ");
    expect(classes.map(rulesFor).join("")).toContain("border-top-width: 0px");
  });

  test("a textarea makes the group grow", () => {
    render(() => (
      <InputGroup>
        <InputGroupTextarea aria-label="Notes" />
      </InputGroup>
    ));
    expect(slot("input-group-control").tagName).toBe("TEXTAREA");
    const rules = rulesFor(slot("input-group").className);
    expect(rules).toContain("> textarea){height: auto}");
  });

  test("placeholder and input reach the control", async () => {
    const typed: string[] = [];
    render(() => (
      <InputGroup>
        <InputGroupInput
          aria-label="Handle"
          placeholder="you"
          onInput={(event) => typed.push((event.target as HTMLInputElement).value)}
        />
      </InputGroup>
    ));
    const control = screen.getByRole<HTMLInputElement>("textbox", { name: "Handle" });
    expect(control.placeholder).toBe("you");
    await user.type(control, "ab");
    expect(typed.at(-1)).toBe("ab");
  });

  test("an addon says which edge it is on, and the group's padding rule reads it", () => {
    render(() => (
      <InputGroup>
        <InputGroupInput aria-label="Handle" />
        <InputGroupAddon align="inline-end">.com</InputGroupAddon>
      </InputGroup>
    ));
    const addon = slot("input-group-addon");
    expect(addon.getAttribute("data-align")).toBe("inline-end");

    const rules = rulesFor(slot("input-group").className);
    expect(rules).toContain('> [data-align="inline-end"]) > input');
  });

  // The alignment is an ATTRIBUTE, not a class: one class list carries all
  // four, which is what lets the eight styles reach the rule that decides
  // where an addon sits.
  test("inline-start is the default and it comes first in the flex order", () => {
    render(() => <InputGroupAddon>@</InputGroupAddon>);
    const addon = slot("input-group-addon");
    expect(addon.getAttribute("data-align")).toBe("inline-start");
    expect(rulesFor(addon.className)).toContain('[data-align="inline-start"]{order: -9999}');
  });

  test("a block addon takes a row of its own", () => {
    render(() => <InputGroupAddon align="block-start">@</InputGroupAddon>);
    const addon = slot("input-group-addon");
    expect(addon.getAttribute("data-align")).toBe("block-start");
    expect(rulesFor(addon.className)).toContain('[data-align="block-start"]{width: 100%');
  });

  test("pressing the addon's padding focuses the control", () => {
    render(() => (
      <InputGroup>
        <InputGroupAddon>@</InputGroupAddon>
        <InputGroupInput aria-label="Handle" />
      </InputGroup>
    ));
    slot("input-group-addon").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Handle" }));
  });

  test("pressing a button inside the addon does not steal its press", async () => {
    const presses: string[] = [];
    render(() => (
      <InputGroup>
        <InputGroupInput aria-label="Handle" />
        <InputGroupAddon align="inline-end">
          <InputGroupButton onPress={() => presses.push("clear")}>Clear</InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    ));
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(presses).toEqual(["clear"]);
    expect(document.activeElement).not.toBe(screen.getByRole("textbox", { name: "Handle" }));
  });

  test("the button is a Button under another name, ghost and extra small", () => {
    render(() => <InputGroupButton>Clear</InputGroupButton>);
    const button = slot("input-group-button");
    expect(button.getAttribute("data-variant")).toBe("ghost");
    expect(button.getAttribute("data-size")).toBe("xs");
    const xs = inputGroupButtonVariants();
    expect(rulesFor(xs)).toContain("height: calc(var(--spacing) * 6)");
  });

  test("a caller's own class still wins over both class lists", () => {
    render(() => <InputGroupButton class="mine">Clear</InputGroupButton>);
    expect(slot("input-group-button").className.split(" ")).toContain("mine");
  });

  test("text inside the border is muted and not a control", () => {
    render(() => <InputGroupText>USD</InputGroupText>);
    const text = slot("input-group-text");
    expect(text.tagName).toBe("SPAN");
    expect(rulesFor(text.className)).toContain("color: var(--muted-foreground)");
  });

  test("disabled keeps the outer border at full opacity and dims inner controls and addons cleanly", () => {
    render(() => (
      <InputGroup isDisabled>
        <InputGroupAddon>@</InputGroupAddon>
        <InputGroupInput aria-label="Handle" disabled />
        <InputGroupAddon align="inline-end">
          <InputGroupButton disabled>Clear</InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    ));
    expect(slot("input-group").getAttribute("data-disabled")).toBe("");
    const groupRules = rulesFor(slot("input-group").className);
    expect(groupRules).not.toContain("opacity: 50%");
    expect(groupRules).toContain("background-color: var(--muted)");
    expect(groupRules).toContain("color: var(--muted-foreground)");
    expect(groupRules).toContain('[data-slot="input-group-control"]{opacity: 65%}');
    expect(groupRules).toContain('[data-slot="input-group-addon"]{opacity: 65%}');
    expect(rulesFor(slot("input-group-addon").className)).not.toContain("opacity: 50%");
    expect(rulesFor(slot("input-group-control").className)).toContain(":disabled{opacity: 65%}");
    expect(rulesFor(slot("input-group-button").className)).toContain("opacity: 100%");
  });
});

describe("InputGroup in a right-to-left page", () => {
  test("the addon and the control's padding follow the edge the addon is on", () => {
    render(() => (
      <InputGroup>
        <InputGroupAddon>@</InputGroupAddon>
        <InputGroupInput aria-label="Handle" />
        <InputGroupAddon align="inline-end">.com</InputGroupAddon>
      </InputGroup>
    ));

    const group = rulesFor(slot("input-group").className);
    expect(group).toContain(
      ':has(> [data-align="inline-start"]) > input{padding-inline-start: calc(var(--spacing) * 1.5)',
    );
    expect(group).toContain(
      ':has(> [data-align="inline-end"]) > input{padding-inline-end: calc(var(--spacing) * 1.5)',
    );
    expect(group).not.toContain("padding-left");
    expect(group).not.toContain("padding-right");

    const addon = rulesFor(slot("input-group-addon").className);
    expect(addon).toContain(
      '[data-align="inline-start"]{padding-inline-start: calc(var(--spacing) * 2)',
    );
    expect(addon).toContain(
      '[data-align="inline-end"]{padding-inline-end: calc(var(--spacing) * 2)',
    );
    expect(addon).toContain(
      '[data-align="inline-start"]:has(> button):not(:has(> kbd)){margin-inline-start: -0.3rem',
    );
    expect(addon).toContain('[data-align="inline-end"]:has(> kbd){margin-inline-end: -0.15rem');
    for (const physical of ["padding-left", "padding-right", "margin-left", "margin-right"]) {
      expect(addon).not.toContain(physical);
    }
  });
});

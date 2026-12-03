import { afterEach, describe, expect, test } from "bun:test";
import { createSignal, flush } from "@barqjs/core";
import {
  accessibleName,
  cleanup,
  expectNoAriaViolations,
  render,
  screen,
  user,
} from "@barqjs/testing";

import { rulesFor } from "../test-rules.ts";

import { Field, FieldContent, FieldDescription, FieldLabel, FieldTitle } from "./field.tsx";
import { Label } from "./label.tsx";
import { Switch } from "./switch.tsx";

afterEach(cleanup);

function slot(name: string): HTMLElement {
  return document.querySelector(`:not(input)[data-slot="${name}"]`) as HTMLElement;
}

describe("Switch", () => {
  test("the track and the thumb say checked or unchecked", async () => {
    render(() => <Switch aria-label="Wi-Fi" />);
    expect(slot("switch").getAttribute("data-state")).toBe("unchecked");
    expect(slot("switch-thumb").getAttribute("data-state")).toBe("unchecked");
    await user.click(screen.getByRole("switch"));
    flush();
    expect(slot("switch").getAttribute("data-state")).toBe("checked");
    expect(slot("switch-thumb").getAttribute("data-state")).toBe("checked");
  });

  test("defaultChecked starts it on and onCheckedChange hears it go off", async () => {
    const seen: boolean[] = [];
    render(() => (
      <Switch aria-label="Wi-Fi" defaultChecked onCheckedChange={(on) => seen.push(on)} />
    ));
    const control = screen.getByRole<HTMLInputElement>("switch");
    expect(control.checked).toBe(true);
    await user.click(control);
    flush();
    expect(seen).toEqual([false]);
    expect(control.checked).toBe(false);
  });

  test("checked is the owner's to change", async () => {
    const [on, setOn] = createSignal(false);
    const asked: boolean[] = [];
    render(() => (
      <Switch aria-label="Wi-Fi" checked={on()} onCheckedChange={(next) => asked.push(next)} />
    ));
    const control = screen.getByRole<HTMLInputElement>("switch");
    await user.click(control);
    flush();
    expect(asked).toEqual([true]);
    expect(slot("switch").getAttribute("data-state")).toBe("unchecked");
    setOn(true);
    flush();
    expect(slot("switch").getAttribute("data-state")).toBe("checked");
  });

  test("disabled reaches the input and marks the track and the thumb", () => {
    render(() => <Switch aria-label="Wi-Fi" disabled />);
    const input = screen.getByRole<HTMLInputElement>("switch");
    expect(input.disabled).toBe(true);
    expect(slot("switch").getAttribute("data-disabled")).toBe("");
    expect(slot("switch-thumb").getAttribute("data-disabled")).toBe("");
  });

  test("required reaches the input", () => {
    render(() => <Switch aria-label="Terms" required />);
    expect(screen.getByRole("switch").getAttribute("aria-required")).toBe("true");
  });

  test("right to left, the thumb travels the other way", () => {
    render(() => <Switch aria-label="Wi-Fi" />);
    const rules = rulesFor(slot("switch-thumb").className);
    expect(rules).toContain(":dir(rtl)");
    expect(rules).toContain("--ui-translate-x: calc((100% - 2px) * -1)");
  });
});

describe("Switch, inside a label that is not its own", () => {
  function control(): HTMLInputElement {
    return screen.getByRole<HTMLInputElement>("switch");
  }

  test("it renders no label, so the caller's is the only one", () => {
    render(() => (
      <label>
        Wi-Fi <Switch />
      </label>
    ));
    expect(document.querySelectorAll("label")).toHaveLength(1);
    expect(slot("switch").tagName).toBe("SPAN");
    expect(accessibleName(control())).toBe("Wi-Fi");
  });

  test("a press on the text, on the track or on the thumb toggles it once each", async () => {
    const seen: boolean[] = [];
    render(() => (
      <label>
        <span data-testid="text">Wi-Fi</span>
        <Switch onCheckedChange={(on) => seen.push(on)} />
      </label>
    ));
    await user.click(screen.getByTestId("text"));
    flush();
    expect(seen).toEqual([true]);
    await user.click(slot("switch"));
    flush();
    expect(seen).toEqual([true, false]);
    await user.click(slot("switch-thumb"));
    flush();
    expect(seen).toEqual([true, false, true]);
    expect(slot("switch").getAttribute("data-state")).toBe("checked");
  });

  test("the keyboard's activation toggles it once", () => {
    const seen: boolean[] = [];
    render(() => (
      <label>
        Wi-Fi <Switch onCheckedChange={(on) => seen.push(on)} />
      </label>
    ));
    control().focus();
    // What the platform does for Space on a focused checkbox.
    control().click();
    flush();
    expect(seen).toEqual([true]);
  });

  test("in a field row whose label wraps the row, there is still one label", async () => {
    const seen: boolean[] = [];
    const { container } = render(() => (
      <FieldLabel>
        <Field orientation="horizontal">
          <FieldContent>
            <FieldTitle>Share across devices</FieldTitle>
            <FieldDescription>Focus is shared across devices.</FieldDescription>
          </FieldContent>
          <Switch onCheckedChange={(on) => seen.push(on)} />
        </Field>
      </FieldLabel>
    ));
    expect(document.querySelectorAll("label")).toHaveLength(1);
    expect(accessibleName(control())).toContain("Share across devices");

    await user.click(document.querySelector('[data-slot="field-title"]') as HTMLElement);
    flush();
    expect(seen).toEqual([true]);
    await user.click(slot("switch"));
    flush();
    expect(seen).toEqual([true, false]);
    control().click();
    flush();
    expect(seen).toEqual([true, false, true]);
    expectNoAriaViolations(container);
  });

  test("in a field row with the label beside it, the label reaches it by id", async () => {
    const seen: boolean[] = [];
    render(() => (
      <Field orientation="horizontal">
        <FieldLabel for="2fa">Multi-factor authentication</FieldLabel>
        <Switch id="2fa" onCheckedChange={(on) => seen.push(on)} />
      </Field>
    ));
    expect(document.querySelectorAll("label")).toHaveLength(1);
    expect(accessibleName(control())).toBe("Multi-factor authentication");
    await user.click(document.querySelector("label") as HTMLElement);
    flush();
    expect(seen).toEqual([true]);
  });

  test("on its own, beside a label, a press on the track still toggles it and takes focus", async () => {
    const seen: boolean[] = [];
    render(() => (
      <>
        <Switch id="wifi" onCheckedChange={(on) => seen.push(on)} />
        <Label for="wifi">Wi-Fi</Label>
      </>
    ));
    await user.click(slot("switch"));
    flush();
    expect(seen).toEqual([true]);
    expect(document.activeElement).toBe(control());
  });
});

describe("Switch, required as shadcn means it", () => {
  test("a required switch holds the form until it is on, and still says so", () => {
    render(() => (
      <form data-testid="form">
        <Switch aria-label="Terms" name="terms" required />
      </form>
    ));
    const form = screen.getByTestId<HTMLFormElement>("form");
    const control = screen.getByRole<HTMLInputElement>("switch");
    expect(control.getAttribute("aria-required")).toBe("true");
    expect(form.checkValidity()).toBe(false);

    user.click(control);
    flush();

    expect(form.checkValidity()).toBe(true);
  });

  test("unchecked switch carries a visible border and targets real field-label slots", () => {
    render(() => (
      <Field>
        <FieldLabel>
          <Switch aria-label="Notifications" />
        </FieldLabel>
      </Field>
    ));
    const rules = rulesFor(slot("switch").className);
    expect(rules).toContain(":where(:not([data-selected]))");
    expect(rules).toContain("border-top-color:");
    expect(rules).toContain('[data-slot="field-label"]');
    expect(rules).not.toContain(".group\\/field-label");
  });

  test("dark thumbs distinguish OFF and ON cleanly with pill track framing", () => {
    render(() => <Switch aria-label="Dark mode" defaultChecked />);
    const trackRules = rulesFor(slot("switch").className);
    expect(trackRules).toContain("height: calc(var(--spacing) * 5)");
    expect(trackRules).toContain("padding-top: 2px");

    const thumbRules = rulesFor(slot("switch-thumb").className);
    expect(thumbRules).toContain("width: 14px");
    expect(thumbRules).toContain("height: 14px");
    expect(thumbRules).toContain("background-color: var(--muted-foreground)");
    expect(thumbRules).toContain(
      "background-color: color-mix(in oklab, var(--foreground) 60%, var(--background))",
    );
    expect(thumbRules).toContain("background-color: var(--primary-foreground)");
    expect(thumbRules).toContain("color-mix(in oklab, var(--primary) 60%, transparent)");
  });

  test("a sibling Label dims when a disabled peer switch carries data-disabled", () => {
    render(() => (
      <>
        <Switch id="disabled-wifi" disabled />
        <Label for="disabled-wifi">Wi-Fi</Label>
      </>
    ));
    const label = document.querySelector('[data-slot="label"]') as HTMLElement;
    expect(rulesFor(label.className)).toContain(
      ":is(:where(.peer):is(:disabled, [data-disabled]) ~ *)",
    );
  });
});

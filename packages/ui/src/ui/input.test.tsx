import { describe, expect, test } from "bun:test";
import { render, screen, user } from "@barqjs/testing";

import { rulesFor } from "../test-rules.ts";

import { Input, inputVariants } from "./input.tsx";

describe("Input density", () => {
  test("the default is the height it always was", () => {
    render(() => <Input aria-label="Name" />);
    expect(screen.getByLabelText("Name").getAttribute("data-size")).toBe("default");
  });

  test("sm says so where the CSS can read it", () => {
    render(() => <Input size="sm" aria-label="X" />);
    expect(screen.getByLabelText("X").getAttribute("data-size")).toBe("sm");
  });

  test("the dense rule is the height NativeSelect's own sm is", () => {
    render(() => <Input size="sm" aria-label="Y" />);
    const rules = rulesFor(screen.getByLabelText("Y").className);
    expect(rules).toContain('[data-size="sm"]');
    expect(rules).toContain("calc(var(--spacing) * 7)");
  });

  test("the variant is not passed through as the attribute of the same name", () => {
    render(() => <Input size="sm" aria-label="Z" />);
    // `size` on an <input> means "how many characters wide", and forwarding the
    // variant would set it to a number nobody asked for.
    expect(screen.getByLabelText("Z").hasAttribute("size")).toBe(false);
  });
});

describe("Input, as a native input", () => {
  test("what an input takes reaches the element", async () => {
    const seen: string[] = [];
    render(() => (
      <Input
        aria-label="Code"
        enterKeyHint="done"
        autoCapitalize="characters"
        spellCheck={false}
        aria-required="true"
        onKeyUp={(event) => seen.push(`up:${event.key}`)}
        onPaste={() => seen.push("paste")}
      />
    ));
    const field = screen.getByLabelText<HTMLInputElement>("Code");
    expect(field.getAttribute("enterkeyhint")).toBe("done");
    expect(field.getAttribute("autocapitalize")).toBe("characters");
    expect(field.getAttribute("spellcheck")).toBe("false");
    expect(field.getAttribute("aria-required")).toBe("true");

    user.focus(field);
    user.key("a");
    field.dispatchEvent(new Event("paste", { bubbles: true }));
    expect(seen).toEqual(["up:a", "paste"]);
  });

  test("a checkbox input can be checked from the prop", () => {
    render(() => <Input type="checkbox" aria-label="Agree" checked />);
    expect(screen.getByLabelText<HTMLInputElement>("Agree").checked).toBe(true);
  });

  test("email, url, and tel inputs default to dir=ltr unless overridden", () => {
    render(() => (
      <>
        <Input type="email" aria-label="Email" />
        <Input type="url" aria-label="Website" />
        <Input type="tel" aria-label="Phone" />
        <Input type="email" dir="rtl" aria-label="Custom Email" />
        <Input type="text" aria-label="Name" />
      </>
    ));
    expect(screen.getByLabelText("Email").getAttribute("dir")).toBe("ltr");
    expect(screen.getByLabelText("Website").getAttribute("dir")).toBe("ltr");
    expect(screen.getByLabelText("Phone").getAttribute("dir")).toBe("ltr");
    expect(screen.getByLabelText("Custom Email").getAttribute("dir")).toBe("rtl");
    expect(screen.getByLabelText("Name").hasAttribute("dir")).toBe(false);
  });
});

describe("inputVariants", () => {
  test("is the input's own classes, for an input another component draws", () => {
    render(() => <Input aria-label="Name" />);
    const drawn = screen.getByRole("textbox").className.split(" ");
    for (const one of inputVariants().split(" ")) expect(drawn).toContain(one);
  });

  test("sets explicit foreground colour so text stays legible inside an invalid Field", () => {
    expect(rulesFor(inputVariants())).toContain("color: var(--foreground)");
  });
});

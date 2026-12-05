import { describe, expect, test } from "bun:test";

import { cells, flush, createSignal, Show } from "@barqjs/core";
import { render, screen, tick, user } from "@barqjs/testing";
import { Dialog, Modal } from "./dialog.tsx";
import { createFocusManager, focusRing, focusScope, focusableWalker } from "./focus.ts";
import { setInteractionModality } from "./interactions/modality.ts";

interface TrapProps {
  autoFocus?: boolean;
  contain?: boolean;
  restoreFocus?: boolean;
}

function Trap(props: TrapProps) {
  const scope = focusScope({
    contain: cells(props).contain,
    restoreFocus: cells(props).restoreFocus,
    autoFocus: cells(props).autoFocus,
  });

  return (
    <>
      <span hidden ref={scope.startRef} />
      <button type="button">first</button>
      <button type="button">second</button>
      <button type="button">third</button>
      <span hidden ref={scope.endRef} />
    </>
  );
}

describe("focusableWalker", () => {
  test("finds the tabbable elements in document order", () => {
    const container = document.createElement("div");
    container.innerHTML = `
      <button>a</button>
      <input type="text" />
      <button disabled>skipped</button>
      <div tabindex="-1">not tabbable</div>
      <a href="#x">link</a>
    `;
    document.body.appendChild(container);

    const walker = focusableWalker(container, { tabbable: true });
    const found: string[] = [];
    let node = walker.nextNode();
    while (node !== null) {
      found.push((node as Element).tagName.toLowerCase());
      node = walker.nextNode();
    }

    expect(found).toEqual(["button", "input", "a"]);
    container.remove();
  });

  test("a focusable walk includes tabindex -1", () => {
    const container = document.createElement("div");
    container.innerHTML = `<button>a</button><div tabindex="-1">b</div>`;
    document.body.appendChild(container);

    const walker = focusableWalker(container, { tabbable: false });
    const found: string[] = [];
    let node = walker.nextNode();
    while (node !== null) {
      found.push((node as Element).tagName.toLowerCase());
      node = walker.nextNode();
    }

    expect(found).toEqual(["button", "div"]);
    container.remove();
  });
});

describe("createFocusManager", () => {
  test("moves focus forward, backward, and to the ends", () => {
    let root: HTMLElement | null = null;

    function Toolbar() {
      const manager = createFocusManager(() => root, { tabbable: true, wrap: true });
      return (
        <div
          ref={(el: HTMLElement) => {
            root = el;
          }}
          data-testid="toolbar"
        >
          <button type="button" onClick={() => manager.focusNext()}>
            one
          </button>
          <button type="button">two</button>
          <button type="button">three</button>
        </div>
      );
    }

    render(() => <Toolbar />);
    const manager = createFocusManager(() => root, { tabbable: true, wrap: true });

    manager.focusFirst();
    expect(document.activeElement?.textContent).toBe("one");

    manager.focusNext();
    expect(document.activeElement?.textContent).toBe("two");

    manager.focusPrevious();
    expect(document.activeElement?.textContent).toBe("one");

    manager.focusLast();
    expect(document.activeElement?.textContent).toBe("three");

    manager.focusNext();
    expect(document.activeElement?.textContent).toBe("one");
  });
});

describe("focusScope", () => {
  test("autoFocus lands on the first tabbable element", async () => {
    render(() => <Trap autoFocus />);
    await tick();

    expect(document.activeElement?.textContent).toBe("first");
  });

  test("contain keeps Tab inside", async () => {
    render(() => (
      <>
        <button type="button">outside before</button>
        <Trap autoFocus contain />
        <button type="button">outside after</button>
      </>
    ));
    await tick();

    expect(document.activeElement?.textContent).toBe("first");

    user.tab();
    expect(document.activeElement?.textContent).toBe("second");
    user.tab();
    expect(document.activeElement?.textContent).toBe("third");

    // Past the last element, focus wraps to the first rather than leaving.
    user.tab();
    expect(document.activeElement?.textContent).toBe("first");

    user.tab({ shift: true });
    expect(document.activeElement?.textContent).toBe("third");
  });

  test("without contain, Tab leaves", async () => {
    render(() => (
      <>
        <Trap autoFocus />
        <button type="button">outside after</button>
      </>
    ));
    await tick();

    user.tab();
    user.tab();
    user.tab();

    expect(document.activeElement?.textContent).toBe("outside after");
  });

  test("the manager moves focus inside the scope", async () => {
    let manager: ReturnType<typeof focusScope>["manager"] | undefined;

    function WithManager() {
      const scope = focusScope({});
      manager = scope.manager;
      return (
        <>
          <span hidden ref={scope.startRef} />
          <button type="button">alpha</button>
          <button type="button">beta</button>
          <span hidden ref={scope.endRef} />
        </>
      );
    }

    render(() => <WithManager />);
    await tick();

    manager?.focusFirst();
    expect(document.activeElement?.textContent).toBe("alpha");
    manager?.focusNext();
    expect(document.activeElement?.textContent).toBe("beta");
  });
});

describe("focusRing", () => {
  function Ringed() {
    const { focusProps, isFocused, isFocusVisible } = focusRing();
    return (
      <button
        type="button"
        {...focusProps}
        data-focused={isFocused}
        data-focus-visible={isFocusVisible}
      >
        ring
      </button>
    );
  }

  test("a keyboard focus shows the ring", () => {
    render(() => <Ringed />);
    const button = screen.getByRole("button");

    setInteractionModality("keyboard");
    user.focus(button);

    expect(button.hasAttribute("data-focused")).toBe(true);
    expect(button.hasAttribute("data-focus-visible")).toBe(true);
  });

  test("a pointer focus does not", () => {
    render(() => <Ringed />);
    const button = screen.getByRole("button");

    setInteractionModality("pointer");
    user.focus(button);

    expect(button.hasAttribute("data-focused")).toBe(true);
    expect(button.hasAttribute("data-focus-visible")).toBe(false);
  });

  test("within watches the subtree", () => {
    function Group() {
      const { focusProps, isFocused } = focusRing({ within: true });
      return (
        <div {...focusProps} data-focused={isFocused} data-testid="group">
          <button type="button">inner</button>
        </div>
      );
    }

    render(() => <Group />);
    user.focus(screen.getByRole("button"));

    expect(screen.getByTestId("group").hasAttribute("data-focused")).toBe(true);
  });

  test("static within option allocates only the needed focus handlers", () => {
    let direct!: ReturnType<typeof focusRing>;
    let subtree!: ReturnType<typeof focusRing>;
    let dynamic!: ReturnType<typeof focusRing>;
    function Probe() {
      direct = focusRing();
      subtree = focusRing({ within: true });
      dynamic = focusRing({ within: () => false });
      return null;
    }
    render(() => <Probe />);

    expect("onFocus" in direct.focusProps).toBe(true);
    expect("onFocusIn" in direct.focusProps).toBe(false);
    expect("onFocusIn" in subtree.focusProps).toBe(true);
    expect("onFocus" in subtree.focusProps).toBe(false);
    expect("onFocus" in dynamic.focusProps).toBe(true);
    expect("onFocusIn" in dynamic.focusProps).toBe(true);
  });
});

interface LateProps {
  open: boolean;
}

/**
 * A scope whose sentinels arrive after its effects do.
 *
 * `focusScope` creates its effects in the component body, and the sentinels are
 * refs on JSX built afterwards — later still when the content is inside a
 * `<Show>` or a `<Portal>`. The scope's extent used to be read from two plain
 * fields, so the first read found nothing and nothing told it to look again:
 * the scope stayed empty for its whole life, and an overlay built that way
 * neither autofocused, nor contained Tab, nor closed on Escape. It was
 * invisible under happy-dom only because a bump happened to land after both
 * refs had run.
 */
describe("a scope whose content appears later", () => {
  function Late(props: LateProps) {
    const scope = focusScope({ contain: true, autoFocus: true });
    return (
      <>
        <button type="button">outside</button>
        <Show when={props.open}>
          <span hidden ref={scope.startRef} />
          <button type="button">inside first</button>
          <button type="button">inside second</button>
          <span hidden ref={scope.endRef} />
        </Show>
      </>
    );
  }

  test("autofocus lands inside once the content is there", async () => {
    const [open, setOpen] = createSignal(false);
    render(() => <Late open={open()} />);
    expect(document.activeElement?.textContent).not.toBe("inside first");

    setOpen(true);
    flush();
    await tick();
    flush();

    expect(document.activeElement?.textContent).toBe("inside first");
  });
});

interface ChainProps {
  palette: boolean;
  question: boolean;
  onQuestion: (open: boolean) => void;
}

interface Chained {
  setPalette: (open: boolean) => void;
  setQuestion: (open: boolean) => void;
}

/**
 * A command palette closes as the command it ran opens a dialog, so the
 * dialog's scope starts under the palette's and outlives it. Closing the
 * dialog has to reach what opened the palette.
 */
describe("a scope opened from one that closes", () => {
  function Chain(props: ChainProps) {
    return (
      <>
        <button type="button">editor</button>
        <Modal isOpen={props.palette}>
          <Dialog aria-label="palette">
            <button type="button">revert</button>
          </Dialog>
        </Modal>
        <Modal isOpen={props.question} onOpenChange={props.onQuestion}>
          <Dialog aria-label="question">
            {/* Gone before the scope is, as arc's hosts do it, so focus is on
                <body> when the restore decides whether it is its to make. */}
            <Show when={props.question}>
              <button type="button">cancel</button>
            </Show>
          </Dialog>
        </Modal>
      </>
    );
  }

  function frame(): Promise<void> {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  async function settle(): Promise<void> {
    flush();
    await tick();
    await tick();
    flush();
    await frame();
    await frame();
  }

  async function opened(): Promise<Chained> {
    const [palette, setPalette] = createSignal(false);
    const [question, setQuestion] = createSignal(false);
    render(() => <Chain palette={palette()} question={question()} onQuestion={setQuestion} />);
    screen.getByRole("button", { name: "editor" }).focus();
    setPalette(true);
    await settle();
    expect(document.activeElement?.textContent).toBe("revert");
    return { setPalette, setQuestion };
  }

  test("returns focus to the opener when the first scope leaves after the second took focus", async () => {
    const { setPalette, setQuestion } = await opened();
    setQuestion(true);
    await settle();
    expect(document.activeElement?.textContent).toBe("cancel");

    setPalette(false);
    await settle();
    expect(document.activeElement?.textContent).toBe("cancel");

    await user.keyboard("{Escape}");
    await settle();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "editor" }));
  });

  test("returns focus to the opener when the first scope leaves as the second opens", async () => {
    const { setPalette, setQuestion } = await opened();
    setPalette(false);
    setQuestion(true);
    await settle();
    expect(document.activeElement?.textContent).toBe("cancel");

    await user.keyboard("{Escape}");
    await settle();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "editor" }));
  });
});

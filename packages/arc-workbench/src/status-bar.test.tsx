import { describe, expect, test } from "bun:test";
import { type ParentProps, createSignal, flush } from "@barqjs/core";
import { collectCss } from "@barqjs/css";
import { provideLocale } from "@barqjs/aria/i18n";
import { ariaViolations, render, screen, user } from "@barqjs/testing";
import { fg } from "@barqjs/arc/style";
import type { ClientStatus, ProgressTask } from "@barqjs/arc-code/language";

import { hydrates, settle, wears } from "./test-arc.ts";
import { StatusBar, StatusBarItem, type StatusTask, statusBarStyles } from "./status-bar.tsx";

function slot(name: string): HTMLElement {
  return document.querySelector(`[data-slot="${name}"]`) as HTMLElement;
}

function Arabic(props: ParentProps) {
  provideLocale("ar-EG");
  return <div dir="rtl">{props.children}</div>;
}

describe("StatusBar", () => {
  test("problems, tasks, the cursor and the language, with the caller's items at each end", async () => {
    render(() => (
      <StatusBar
        start={<StatusBarItem>main</StatusBarItem>}
        end={<StatusBarItem priority="low">UTF-8</StatusBarItem>}
        problems={{ error: 2, warning: 1, info: 4 }}
        tasks={[
          { id: "index", label: "Indexing" },
          { id: "build", label: "Building", progress: 0.4 },
        ]}
        cursor={{ line: 12, column: 5, selected: 3 }}
        language="Toy"
      />
    ));
    await settle();
    const bar = screen.getByRole("group", { name: "Status bar" });
    expect(
      bar.querySelector('[data-slot="status-bar-start"]')?.firstElementChild?.textContent,
    ).toBe("main");
    expect(screen.getByRole("group", { name: "2 errors, 1 warning" }).textContent).toBe("21");
    expect(screen.getByRole("status", { name: "Indexing" })).toBeDefined();
    const progress = screen.getByRole("progressbar", { name: "Building" });
    expect(progress.getAttribute("aria-valuenow")).toBe("40");
    expect(bar.textContent).toContain("40%");
    expect(slot("status-bar-cursor").textContent).toBe("Ln 12, Col 5 (3 selected)");
    expect(slot("status-bar-language").tagName).toBe("SPAN");
    expect(slot("status-bar-language").textContent).toBe("Toy");
    expect(slot("status-bar-end").lastElementChild?.textContent).toBe("UTF-8");
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("the counts and the language are buttons when they lead somewhere", async () => {
    const opened: string[] = [];
    render(() => (
      <StatusBar
        problems={{ error: 1, warning: 0 }}
        onProblemsClick={() => opened.push("problems")}
        language="Toy"
        onLanguageClick={() => opened.push("language")}
      />
    ));
    await settle();
    const errorIcon = document.querySelector('[data-slot="severity-icon"][data-severity="error"]');
    const warningIcon = document.querySelector(
      '[data-slot="severity-icon"][data-severity="warning"]',
    );
    expect(wears(errorIcon, fg.toneBase)).toBe(true);
    expect(wears(errorIcon, fg.muted)).toBe(false);
    expect(wears(warningIcon, fg.muted)).toBe(true);
    expect(wears(warningIcon, fg.toneBase)).toBe(false);
    await user.click(screen.getByRole("button", { name: "1 error, 0 warnings. Show problems" }));
    user.tab();
    expect(document.activeElement?.getAttribute("data-slot")).toBe("status-bar-language");
    await user.keyboard("{Enter}");
    expect(opened).toEqual(["problems", "language"]);
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("an item that is a button keeps an item's room: the reset does not take its padding", () => {
    render(() => (
      <StatusBar
        start={
          <>
            <StatusBarItem onPress={() => {}}>Chain 0</StatusBarItem>
            <StatusBarItem>Local</StatusBarItem>
          </>
        }
      />
    ));
    const [button, plain] = [...document.querySelectorAll('[data-slot="status-bar-item"]')];
    const item = statusBarStyles().item;
    expect(button?.tagName).toBe("BUTTON");
    expect(wears(plain, item)).toBe(true);
    expect(wears(button, item)).toBe(true);
  });

  test("tasks come and go, and progress moves", async () => {
    const [tasks, setTasks] = createSignal<StatusTask[]>([]);
    render(() => <StatusBar tasks={tasks()} />);
    await settle();
    expect(document.querySelectorAll('[data-slot="status-bar-task"]')).toHaveLength(0);
    setTasks([{ id: "build", label: "Building", progress: 0.1 }]);
    flush();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("10");
    setTasks([{ id: "build", label: "Building", progress: 1.4 }]);
    flush();
    expect(slot("status-bar-task").textContent).toContain("100%");
    setTasks([]);
    flush();
    expect(document.querySelectorAll('[data-slot="status-bar-task"]')).toHaveLength(0);
  });

  test("a language server says while it starts and once it stopped, and its work is a task", async () => {
    const [status, setStatus] = createSignal<ClientStatus>("connecting");
    const [progress, setProgress] = createSignal<ProgressTask[]>([]);
    let pressed = 0;
    render(() => (
      <StatusBar
        server={{ status, progress }}
        serverName="Toy language server"
        onServerClick={() => pressed++}
      />
    ));
    await settle();
    const starting = screen.getByRole("button", { name: "Starting Toy language server" });
    expect(starting.getAttribute("data-slot")).toBe("status-bar-server");
    setStatus("ready");
    setProgress([
      { token: 7, title: "Indexing", message: "lib.toy", percentage: 40, cancellable: false },
    ]);
    flush();
    expect(document.querySelector('[data-slot="status-bar-server"]')).toBeNull();
    expect(slot("status-bar-task").textContent).toContain("Indexing: lib.toy");
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("40");
    setStatus("failed");
    flush();
    await user.click(screen.getByRole("button", { name: "Toy language server stopped" }));
    expect(pressed).toBe(1);
  });

  test("with a delay a quick task never shows, and a long one shows once the delay is up", async () => {
    const [tasks, setTasks] = createSignal<StatusTask[]>([]);
    render(() => <StatusBar tasks={tasks()} taskDelay={40} />);
    function shown(): number {
      return document.querySelectorAll('[data-slot="status-bar-task"]').length;
    }
    setTasks([{ id: "quick", label: "Saving" }]);
    flush();
    expect(shown()).toBe(0);
    setTasks([]);
    flush();
    await new Promise((done) => setTimeout(done, 60));
    flush();
    expect(shown()).toBe(0);

    setTasks([{ id: "deploy", label: "Deploying" }]);
    flush();
    expect(shown()).toBe(0);
    await new Promise((done) => setTimeout(done, 60));
    flush();
    expect(shown()).toBe(1);
    expect(slot("status-bar-task").textContent).toContain("Deploying");
    setTasks([]);
    flush();
    expect(shown()).toBe(0);
  });

  test("on a narrow bar the low items and the task words step aside, by container query", () => {
    render(() => (
      <StatusBar cursor={{ line: 1, column: 1 }} tasks={[{ id: "t", label: "Saving" }]} />
    ));
    const styles = statusBarStyles();
    expect(wears(slot("status-bar-cursor"), styles.low)).toBe(true);
    expect(wears(slot("status-bar-task-label"), styles.label)).toBe(true);
    expect(slot("status-bar-task-label").getAttribute("aria-hidden")).toBe("true");
    expect(wears(slot("status-bar"), styles.root)).toBe(true);
    expect(collectCss()).toContain("@container (width >= 32rem)");
  });

  test("right to left, in the locale's digits", async () => {
    render(() => (
      <Arabic>
        <StatusBar
          problems={{ error: 2, warning: 1 }}
          tasks={[{ id: "b", label: "يبني", progress: 0.5 }]}
          language="توي"
        />
      </Arabic>
    ));
    await settle();
    expect(slot("status-bar-problems").textContent).toBe("٢١");
    expect(slot("status-bar-task").textContent).toContain("٥٠");
    expect(slot("status-bar-language").textContent).toBe("توي");
  });
});

describe("a status bar hydrates", () => {
  test("what the server wrote", async () => {
    const result = await hydrates(`
      import { StatusBar } from "<arc>";
      export function Page() {
        return (
          <StatusBar
            problems={{ error: 1, warning: 2 }}
            onProblemsClick={() => {}}
            tasks={[{ id: "a", label: "Indexing" }, { id: "b", label: "Building", progress: 0.5 }]}
            cursor={{ line: 3, column: 9 }}
            language="Toy"
          />
        );
      }
    `);
    expect(result.container.querySelectorAll('[data-slot="status-bar-task"]')).toHaveLength(2);
    result.unmount();
  });
});

describe("StatusBarItem tone", () => {
  test("a toned item leads with a dot in its tone, hidden from a screen reader", async () => {
    let pressed = 0;
    render(() => (
      <StatusBar
        start={
          <StatusBarItem tone="warning" label="Network testnet06" onPress={() => (pressed += 1)}>
            testnet06
          </StatusBarItem>
        }
      />
    ));
    const item = screen.getByRole("button", { name: "Network testnet06" });
    const dot = item.querySelector("[data-tone]");
    expect(dot?.getAttribute("data-tone")).toBe("warning");
    expect(dot?.getAttribute("aria-hidden")).toBe("true");
    await user.click(item);
    expect(pressed).toBe(1);
    expect(await ariaViolations(document.body)).toEqual([]);
  });
});

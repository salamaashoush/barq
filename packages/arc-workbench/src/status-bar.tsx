import { type Child, For, Show, createMemo, createSignal, onCleanup } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { useLocale } from "@barqjs/aria/i18n";
import { on } from "@barqjs/ui/conditions";
import { Progress } from "@barqjs/ui/progress";
import { Spinner } from "@barqjs/ui/spinner";

import { arcLayer as arc } from "@barqjs/arc/style";
import { type Customisable, parts } from "@barqjs/arc";
import type { SourcePosition, Tone } from "@barqjs/arc";
import {
  bg,
  control,
  edge,
  fg,
  focus,
  gap,
  glyph,
  interaction,
  layout,
  rhythm,
  rounded,
  space,
  target,
  tone as tones,
  truncate,
  type,
} from "@barqjs/arc/style";
import { useArcMessages } from "@barqjs/arc";
import type { LanguageServerState } from "./language-sync.ts";
import { cachedNumberFormat } from "./number-format.ts";
import { type ProblemCounts, SeverityIcon } from "./problems-panel.tsx";
import * as english from "@barqjs/arc/english";

const WORDS = {
  problemsSummary: english.problemsSummary,
  statusBar: english.statusBar,
  showProblems: english.showProblems,
  cursorPosition: english.cursorPosition,
  cursorSelected: english.cursorSelected,
  changeLanguage: english.changeLanguage,
  languageServer: english.languageServer,
  languageServerStarting: english.languageServerStarting,
  languageServerStopped: english.languageServerStopped,
};

/** Work going on in the background: a build, an index, a download. */
export interface StatusTask {
  id: string;
  label: string;
  /** How far along, from 0 to 1. Left out, it is going with no known end. */
  progress?: number;
}

/** Where the caret is, and how much is selected. */
export interface StatusCursor extends SourcePosition {
  /** Characters selected. */
  selected?: number;
}

const hiddenWhenCompact = { display: { default: "none", [on.cqMd]: "inline" } };

export const statusBarStyles = variants({
  slots: {
    root: arc(layout.container, layout.minZero, bg.sunken, edge.top, type.xs, fg.muted),
    // A row tall, and its first item's content 10px in: under the activity
    // bar's glyphs.
    bar: arc(layout.row, layout.between, gap[1], layout.minZero, {
      paddingInline: "4px",
      minHeight: rhythm.row,
    }),
    group: arc(layout.row, layout.minZero, { gap: "2px" }),
    item: arc(layout.inlineRow, gap[1], glyph.sm, layout.nowrap, layout.minZero, rounded.sm, {
      paddingInline: "6px",
      minHeight: rhythm.row,
    }),
    button: arc(control.bare, interaction.hover, focus.visible, target.size),
    low: arc({ display: { default: "none", [on.cqMd]: "inline-flex" } }),
    label: arc(truncate, hiddenWhenCompact),
    icon: arc(layout.inlineCentre, glyph.sm),
    dot: arc(layout.noShrink, rounded.full, bg.toneSolid, {
      display: "inline-block",
      inlineSize: "0.5rem",
      blockSize: "0.5rem",
    }),
    count: arc(type.numeric),
    pair: arc(layout.inlineRow, gap[1]),
    problems: arc(gap[2]),
    progress: arc({
      width: space.x16,
      backgroundColor: "color-mix(in oklab, var(--foreground) 12%, transparent)",
    }),
    percent: arc(type.numeric, hiddenWhenCompact),
  },
});

type Slots = ReturnType<typeof statusBarStyles>;

export interface StatusBarItemProps {
  children?: Child;
  /** Makes it a button. */
  onPress?: () => void;
  /** Names it to a screen reader, in place of its text. */
  label?: string;
  /** `low` is left out on a narrow bar, a phone's. @default "high" */
  priority?: "high" | "low";
  /** A dot in this tone before it: a network that is local, a test one, the main one. */
  tone?: Tone;
  class?: string;
  /** @default "status-bar-item" */
  slot?: string;
}

/** One entry of a `StatusBar`: words, an icon and a count, or a button. */
export function StatusBarItem(props: StatusBarItemProps) {
  const cls = statusBarStyles();
  function own(): string {
    // The button's reset goes first: its padding is the item's, not the
    // bare control's none.
    return arc(
      props.onPress === undefined ? undefined : cls.button,
      cls.item,
      props.priority === "low" ? cls.low : undefined,
      props.class,
    );
  }
  function dot(): Child {
    const tone = props.tone;
    return tone === undefined ? undefined : (
      <span class={arc(cls.dot, tones[tone])} data-tone={tone} aria-hidden="true" />
    );
  }
  return (
    <Show
      when={props.onPress !== undefined}
      fallback={
        <span
          class={own()}
          data-slot={props.slot ?? "status-bar-item"}
          aria-label={props.label}
          role={props.label === undefined ? undefined : "group"}
        >
          {dot()}
          {props.children}
        </span>
      }
    >
      <button
        type="button"
        class={own()}
        data-slot={props.slot ?? "status-bar-item"}
        aria-label={props.label}
        onClick={() => props.onPress?.()}
      >
        {dot()}
        {props.children}
      </button>
    </Show>
  );
}

export interface StatusBarProps extends Customisable<Slots> {
  /** Names the bar. @default "Status bar" */
  "aria-label"?: string;
  /** The caller's own items at the start, before the problems: a branch, a connection. */
  start?: Child;
  /** The caller's own items at the end, after the language. */
  end?: Child;
  /** The document's language, by name. */
  language?: string;
  /** Makes the language a button: pick another. */
  onLanguageClick?: () => void;
  cursor?: StatusCursor;
  /** The problems found, counted: their errors and warnings are shown. */
  problems?: Partial<ProblemCounts>;
  /** Makes the counts a button: open the problems. */
  onProblemsClick?: () => void;
  tasks?: readonly StatusTask[];
  /**
   * A language server: an item while it starts or after it stopped, and the
   * work it reports among the tasks.
   */
  server?: LanguageServerState;
  /** Names the server: "Pact language server". @default "Language server" */
  serverName?: string;
  /** Makes the server's item a button: its status, a restart. */
  onServerClick?: () => void;
  /**
   * How long a task runs, in milliseconds, before the bar shows it: work
   * that finishes within a glance never flashes past. @default 0
   */
  taskDelay?: number;
  id?: string;
}

/**
 * The strip along the foot of a workbench: what is going on and where the
 * caret is, each a click from its panel.
 *
 * ```tsx
 * <StatusBar
 *   problems={{ error: 2, warning: 1 }}
 *   onProblemsClick={() => setPanel("problems")}
 *   tasks={[{ id: "build", label: "Building", progress: 0.4 }]}
 *   cursor={{ line: 12, column: 5 }}
 *   language="Toy"
 * />
 * ```
 *
 * `server` takes a language client: it says while the server starts and
 * once it has stopped, and lists the work it reports with the tasks.
 * `start` and `end` take the caller's own `StatusBarItem`s. On a narrow bar,
 * a phone's, the cursor, the language and every `low` item step aside and a
 * task keeps its spinner or bar without its words, which a screen reader
 * still hears. It is not a live region: a caret that moves on every key
 * would talk over the typing.
 */
/**
 * The tasks that have run for `delay` or longer: each is timed from the
 * first time it is seen, and forgotten once it is gone.
 */
function delayedTasks(
  tasks: () => readonly StatusTask[],
  delay: () => number,
): () => readonly StatusTask[] {
  const since = new Map<string, number>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const [tick, setTick] = createSignal(0, { ownedWrite: true });
  onCleanup(() => {
    for (const timer of timers) clearTimeout(timer);
  });
  return createMemo(() => {
    const wait = delay();
    const all = tasks();
    if (wait <= 0) return all;
    tick();
    const now = Date.now();
    const ids = new Set(all.map((task) => task.id));
    for (const id of since.keys()) if (!ids.has(id)) since.delete(id);
    return all.filter((task) => {
      const first = since.get(task.id);
      if (first === undefined) {
        since.set(task.id, now);
        const timer = setTimeout(() => {
          timers.delete(timer);
          setTick((count) => count + 1);
        }, wait);
        timers.add(timer);
        return false;
      }
      return now - first >= wait;
    });
  });
}

export function StatusBar(props: StatusBarProps) {
  const messages = useArcMessages(WORDS);
  const locale = useLocale();
  const tasks = delayedTasks(
    () => [
      ...(props.server?.progress() ?? []).map((task): StatusTask => ({
        id: `server:${String(task.token)}`,
        label: task.message === undefined ? task.title : `${task.title}: ${task.message}`,
        ...(task.percentage === undefined ? {} : { progress: task.percentage / 100 }),
      })),
      ...(props.tasks ?? []),
    ],
    () => props.taskDelay ?? 0,
  );
  function serverStatus(): "starting" | "stopped" | undefined {
    const status = props.server?.status();
    if (status === "connecting") return "starting";
    if (status === "failed") return "stopped";
    return undefined;
  }
  function serverText(): string {
    const name = props.serverName ?? messages().languageServer;
    return serverStatus() === "stopped"
      ? messages().languageServerStopped(name)
      : messages().languageServerStarting(name);
  }
  function cls(): Slots {
    return parts(statusBarStyles(), props.classes);
  }
  function errors(): number {
    return props.problems?.error ?? 0;
  }
  function warnings(): number {
    return props.problems?.warning ?? 0;
  }
  function count(value: number): string {
    return cachedNumberFormat(locale().locale, "integer").format(value);
  }
  function percent(value: number): string {
    return cachedNumberFormat(locale().locale, "percent", { style: "percent" }).format(
      Math.min(1, Math.max(0, value)),
    );
  }
  function problemsLabel(): string {
    return messages().problemsSummary(errors(), warnings());
  }
  return (
    <div
      class={arc(cls().root, props.class, props.className)}
      id={props.id}
      data-slot="status-bar"
      role="group"
      aria-label={props["aria-label"] ?? messages().statusBar}
    >
      <div class={cls().bar} data-slot="status-bar-bar">
        <div class={cls().group} data-slot="status-bar-start">
          {props.start}
          <Show when={serverStatus() !== undefined}>
            <StatusBarItem
              slot="status-bar-server"
              onPress={props.onServerClick}
              label={serverText()}
            >
              <Show
                when={serverStatus() === "stopped"}
                fallback={<Spinner class={cls().icon} label={serverText()} />}
              >
                <SeverityIcon severity="error" class={cls().icon} />
              </Show>
              <span class={cls().label} aria-hidden="true">
                {serverText()}
              </span>
            </StatusBarItem>
          </Show>
          <Show when={props.problems !== undefined}>
            <StatusBarItem
              slot="status-bar-problems"
              class={cls().problems}
              onPress={props.onProblemsClick}
              label={
                props.onProblemsClick === undefined
                  ? problemsLabel()
                  : messages().showProblems(problemsLabel())
              }
            >
              <span class={cls().pair}>
                <SeverityIcon
                  severity="error"
                  class={arc(cls().icon, errors() === 0 ? fg.muted : undefined)}
                />
                <span class={cls().count} aria-hidden="true">
                  {count(errors())}
                </span>
              </span>
              <span class={cls().pair}>
                <SeverityIcon
                  severity="warning"
                  class={arc(cls().icon, warnings() === 0 ? fg.muted : undefined)}
                />
                <span class={cls().count} aria-hidden="true">
                  {count(warnings())}
                </span>
              </span>
            </StatusBarItem>
          </Show>
          <For each={tasks()}>
            {(task: StatusTask) => (
              <StatusBarItem slot="status-bar-task">
                <Show
                  when={task.progress !== undefined}
                  fallback={<Spinner class={cls().icon} label={task.label} />}
                >
                  <Progress
                    class={cls().progress}
                    value={Math.round((task.progress ?? 0) * 100)}
                    aria-label={task.label}
                  />
                </Show>
                <span class={cls().label} data-slot="status-bar-task-label" aria-hidden="true">
                  {task.label}
                </span>
                <Show when={task.progress !== undefined}>
                  <span class={cls().percent} aria-hidden="true">
                    {percent(task.progress ?? 0)}
                  </span>
                </Show>
              </StatusBarItem>
            )}
          </For>
        </div>
        <div class={cls().group} data-slot="status-bar-end">
          <Show when={props.cursor !== undefined}>
            <StatusBarItem slot="status-bar-cursor" priority="low">
              {messages().cursorPosition(props.cursor?.line ?? 1, props.cursor?.column ?? 1)}
              <Show when={(props.cursor?.selected ?? 0) > 0}>
                {` ${messages().cursorSelected(props.cursor?.selected ?? 0)}`}
              </Show>
            </StatusBarItem>
          </Show>
          <Show when={props.language !== undefined}>
            <StatusBarItem
              slot="status-bar-language"
              priority="low"
              onPress={props.onLanguageClick}
              label={
                props.onLanguageClick === undefined
                  ? undefined
                  : messages().changeLanguage(props.language ?? "")
              }
            >
              {props.language}
            </StatusBarItem>
          </Show>
          {props.end}
        </div>
      </div>
    </div>
  );
}

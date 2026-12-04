import { For, Show, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ChevronRight } from "@barqjs/lucide/icons/chevron-right";
import { SquarePen } from "@barqjs/lucide/icons/square-pen";
import { Badge } from "@barqjs/ui/badge";
import { Button } from "@barqjs/ui/button";
import { tokens } from "@barqjs/ui/theme/tokens";

import { CopyButton, type Customisable, EmptyState, IconButton, parts } from "@barqjs/arc";
import {
  arcLayer as arc,
  bg,
  edge,
  expandChevron,
  fg,
  focus,
  gap,
  interaction,
  layout,
  place,
  plainList,
  space,
  square,
  surface,
  tone,
  truncate,
  type,
} from "@barqjs/arc/style";

export interface StackFrame {
  id?: string;
  filename?: string;
  fn?: string;
  lineno?: number;
  colno?: number;
  contextLine?: string;
  preContext?: readonly string[];
  postContext?: readonly string[];
  inApp?: boolean;
  symbolicated?: boolean;
}

export const stackTraceStyles = variants({
  slots: {
    root: arc(surface.card, layout.column, { overflow: "hidden" }),
    header: arc(
      surface.sunken,
      edge.bottom,
      layout.row,
      layout.between,
      layout.wrap,
      gap[2],
      place.paddedBar,
    ),
    title: arc(type.label),
    list: arc(plainList, layout.column),
    frame: arc(layout.column, { "& + &": { borderBlockStart: `1px solid ${tokens.border}` } }),
    frameDim: arc({ opacity: "0.65" }),
    frameHead: arc(layout.row, layout.between, gap[2], place.paddedBar, { paddingBlock: space.x2 }),
    frameToggle: arc(
      layout.row,
      gap[2],
      layout.grow,
      layout.minZero,
      bg.transparent,
      edge.none,
      focus.visible,
      interaction.pressable,
      { padding: space.x0, textAlign: "start" },
    ),
    chevron: arc(expandChevron, fg.muted),
    fnName: arc(type.mono, type.xs, type.strong, fg.default),
    location: arc(type.mono, type.xs, fg.muted, truncate, layout.minZero),
    badges: arc(layout.row, gap[1.5], layout.noShrink),
    sourceWrap: arc(surface.sunken, edge.top, type.mono, type.xs, layout.scrollInline, {
      paddingBlock: space.x1_5,
    }),
    sourceLine: arc(layout.row, gap[3], { paddingInline: space.x3, lineHeight: "1.55" }),
    sourceErrorLine: arc(tone.danger, bg.tone, {
      borderInlineStart: "2px solid var(--danger)",
    }),
    gutter: arc(fg.faint, type.numeric, layout.noShrink, {
      minWidth: "2.5rem",
      textAlign: "end",
      userSelect: "none",
    }),
    codeText: arc(type.written, layout.minZero),
  },
});

export type StackTraceSlots = ReturnType<typeof stackTraceStyles>;

export interface StackTraceProps extends Customisable<StackTraceSlots> {
  frames: readonly StackFrame[];
  title?: string;
  /** Default filter to show only application (`inApp: true`) frames when both exist. @default false */
  inAppOnlyDefault?: boolean;
  /** Opens a frame's file at its line: a button on each frame that names both, library frames aside. */
  onOpenFrame?: (frame: StackFrame) => void;
  id?: string;
}

function frameLocation(frame: StackFrame): string {
  const file = frame.filename ?? "<anonymous>";
  if (frame.lineno === undefined) return file;
  return frame.colno !== undefined
    ? `${file}:${String(frame.lineno)}:${String(frame.colno)}`
    : `${file}:${String(frame.lineno)}`;
}

function hasContext(frame: StackFrame): boolean {
  return (
    frame.contextLine !== undefined ||
    (frame.preContext?.length ?? 0) > 0 ||
    (frame.postContext?.length ?? 0) > 0
  );
}

/**
 * Interactive error stack trace viewer (Sentry / Node / Rust / browser errors)
 * with expandable source context highlighting the failing line, in-app frame
 * filtering, source-map symbolication badges, and one-click location copy.
 */
export function StackTrace(props: StackTraceProps) {
  function firstContextIdx(): ReadonlySet<number> {
    const idx = props.frames.findIndex((f) => hasContext(f) && f.inApp !== false);
    if (idx !== -1) return new Set([idx]);
    const anyIdx = props.frames.findIndex(hasContext);
    return anyIdx !== -1 ? new Set([anyIdx]) : new Set();
  }

  const [inAppOnly, setInAppOnly] = createSignal(props.inAppOnlyDefault === true, {
    ownedWrite: true,
  });
  const [openFrames, setOpenFrames] = createSignal<ReadonlySet<number>>(firstContextIdx(), {
    ownedWrite: true,
  });

  function cls(): StackTraceSlots {
    return parts(stackTraceStyles(), props.classes);
  }

  function hasMixedFrames(): boolean {
    return (
      props.frames.some((f) => f.inApp === true) && props.frames.some((f) => f.inApp === false)
    );
  }

  function visibleFrames(): readonly StackFrame[] {
    if (!inAppOnly()) return props.frames;
    return props.frames.filter((f) => f.inApp !== false);
  }

  function toggleFrame(idx: number): void {
    setOpenFrames((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }

  return (
    <Show
      when={props.frames.length > 0}
      fallback={<EmptyState placement="section" heading="No stack frames" />}
    >
      <section
        id={props.id}
        class={arc(cls().root, props.class, props.className)}
        data-slot="stack-trace"
      >
        <header class={cls().header}>
          <span class={cls().title}>{props.title ?? "Stack trace"}</span>
          <Show when={hasMixedFrames()}>
            <Button type="button" size="sm" variant="ghost" onPress={() => setInAppOnly((v) => !v)}>
              {inAppOnly() ? "Show all frames" : "App frames only"}
            </Button>
          </Show>
        </header>

        <ol class={cls().list} dir="ltr">
          <For each={visibleFrames()}>
            {(frame, idx) => {
              function expandable(): boolean {
                return hasContext(frame);
              }
              function isOpen(): boolean {
                return expandable() && openFrames().has(idx());
              }
              function preStart(): number {
                return (frame.lineno ?? 1) - (frame.preContext?.length ?? 0);
              }
              const loc = frameLocation(frame);
              return (
                <li
                  class={arc(cls().frame, frame.inApp === false ? cls().frameDim : undefined)}
                  data-slot="stack-frame"
                >
                  <div class={cls().frameHead}>
                    <button
                      type="button"
                      class={cls().frameToggle}
                      disabled={!expandable()}
                      aria-expanded={expandable() ? isOpen() : undefined}
                      data-open={isOpen() ? "" : undefined}
                      onClick={() => {
                        if (expandable()) toggleFrame(idx());
                      }}
                    >
                      <Show
                        when={expandable()}
                        fallback={
                          <span class={arc(layout.noShrink, square.x4)} aria-hidden="true" />
                        }
                      >
                        <ChevronRight class={cls().chevron} aria-hidden="true" />
                      </Show>
                      <span class={cls().fnName}>{frame.fn ?? "<anonymous>"}</span>
                      <span class={cls().location}>{loc}</span>
                    </button>
                    <div class={cls().badges}>
                      <Show when={frame.inApp === true}>
                        <Badge variant="secondary">In app</Badge>
                      </Show>
                      <Show when={frame.symbolicated === true}>
                        <Badge variant="outline">Mapped</Badge>
                      </Show>
                      <Show
                        when={
                          props.onOpenFrame !== undefined &&
                          frame.inApp !== false &&
                          frame.filename !== undefined &&
                          frame.lineno !== undefined
                        }
                      >
                        <IconButton
                          label={`Open ${loc}`}
                          size="xs"
                          data-slot="stack-frame-open"
                          onPress={() => props.onOpenFrame?.(frame)}
                        >
                          <SquarePen />
                        </IconButton>
                      </Show>
                      <CopyButton value={loc} label={`Copy ${loc}`} />
                    </div>
                  </div>

                  <Show when={isOpen()}>
                    <div class={cls().sourceWrap} data-slot="stack-frame-source">
                      <For each={frame.preContext ?? []}>
                        {(line, i) => (
                          <div class={cls().sourceLine}>
                            <span class={cls().gutter}>{String(preStart() + i())}</span>
                            <span class={cls().codeText}>{line || " "}</span>
                          </div>
                        )}
                      </For>
                      <Show when={frame.contextLine !== undefined}>
                        <div class={arc(cls().sourceLine, cls().sourceErrorLine)}>
                          <span class={cls().gutter}>{String(frame.lineno ?? 1)}</span>
                          <span class={cls().codeText}>{frame.contextLine || " "}</span>
                        </div>
                      </Show>
                      <For each={frame.postContext ?? []}>
                        {(line, i) => (
                          <div class={cls().sourceLine}>
                            <span class={cls().gutter}>
                              {String((frame.lineno ?? 1) + 1 + i())}
                            </span>
                            <span class={cls().codeText}>{line || " "}</span>
                          </div>
                        )}
                      </For>
                    </div>
                  </Show>
                </li>
              );
            }}
          </For>
        </ol>
      </section>
    </Show>
  );
}

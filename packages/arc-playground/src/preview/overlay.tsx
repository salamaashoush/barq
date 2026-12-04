import { For, Show, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { type Customisable, IconButton, type SourceLocation, parts } from "@barqjs/arc";
import {
  arcLayer as arc,
  edge,
  fg,
  gap,
  layout,
  rounded,
  space,
  surface,
  type,
} from "@barqjs/arc/style";
import { type Problem, type StackFrame, StackTrace } from "@barqjs/arc-workbench";
import { ChevronLeft } from "@barqjs/lucide/icons/chevron-left";
import { ChevronRight } from "@barqjs/lucide/icons/chevron-right";
import { CircleX } from "@barqjs/lucide/icons/circle-x";
import { X } from "@barqjs/lucide/icons/x";
import { Button } from "@barqjs/ui/button";

import type { PreviewException } from "./console.ts";

export interface PreviewOverlayMessages {
  buildFailed: string;
  openInEditor: string;
  dismiss: string;
  previous: string;
  next: string;
  stack: string;
  position: (index: number, count: number) => string;
}

export const PREVIEW_OVERLAY_ENGLISH: PreviewOverlayMessages = {
  buildFailed: "The build failed",
  openInEditor: "Open in editor",
  dismiss: "Dismiss",
  previous: "Previous error",
  next: "Next error",
  stack: "Stack",
  position: (index, count) => `${String(index)} of ${String(count)}`,
};

export const previewOverlayStyles = variants({
  slots: {
    root: arc(layout.column, {
      position: "absolute",
      inset: "0px",
      zIndex: "1",
      alignItems: "center",
      overflowY: "auto",
      padding: space.x6,
      backgroundColor: "color-mix(in oklab, var(--background) 72%, transparent)",
    }),
    card: arc(surface.card, edge.all, rounded.md, layout.column, gap[3], {
      boxSizing: "border-box",
      width: "100%",
      maxWidth: "52rem",
      padding: space.x4,
      borderBlockStart: "3px solid var(--danger)",
      boxShadow: "var(--shadow-lg)",
    }),
    head: arc(layout.row, gap[2], { alignItems: "center" }),
    icon: arc(fg.danger, layout.noShrink, { width: "16px", height: "16px" }),
    title: arc(type.label, fg.danger, layout.grow, layout.minZero),
    position: arc(type.meta, type.numeric, fg.muted, layout.noShrink),
    message: arc(type.mono, type.sm, {
      margin: 0,
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
    }),
    problems: arc(layout.column, gap[3]),
  },
});

type Slots = ReturnType<typeof previewOverlayStyles>;

export interface PreviewOverlayProps extends Customisable<Slots> {
  /** The build's errors; they come before any runtime error, since the page runs an older build. */
  problems: readonly Problem[];
  exceptions: readonly PreviewException[];
  /** The workspace's text of a file, for the lines around a build error. */
  source?: (uri: string) => string | undefined;
  onOpenLocation?: (location: SourceLocation) => void;
  onDismiss: () => void;
  messages?: Partial<PreviewOverlayMessages>;
}

const AROUND = 3;

function problemFrame(problem: Problem, text: string | undefined): StackFrame {
  const lines = text?.split("\n");
  const at = problem.location.line - 1;
  return {
    fn: problem.source ?? "build",
    filename: problem.location.uri,
    lineno: problem.location.line,
    colno: problem.location.column ?? 1,
    inApp: true,
    ...(lines === undefined || lines[at] === undefined
      ? {}
      : {
          contextLine: lines[at],
          preContext: lines.slice(Math.max(0, at - AROUND), at),
          postContext: lines.slice(at + 1, at + 1 + AROUND),
        }),
  };
}

function locationOf(frame: StackFrame): SourceLocation | undefined {
  if (frame.filename === undefined || frame.lineno === undefined) return undefined;
  return {
    uri: frame.filename,
    line: frame.lineno,
    ...(frame.colno === undefined ? {} : { column: frame.colno }),
  };
}

/**
 * What stopped the preview, drawn over it: the build's errors with the lines
 * around each, or the page's uncaught errors one at a time, each with its
 * stack traced to the workspace, library frames folded, and the failing line
 * of the first workspace frame shown. "Open in editor" goes to that line.
 */
export function PreviewOverlay(props: PreviewOverlayProps) {
  const [index, setIndex] = createSignal(0);
  function messages(): PreviewOverlayMessages {
    return { ...PREVIEW_OVERLAY_ENGLISH, ...props.messages };
  }
  function cls(): Slots {
    return parts(previewOverlayStyles(), props.classes);
  }
  function errors(): readonly Problem[] {
    return props.problems.filter((problem) => problem.severity === "error");
  }
  function current(): PreviewException | undefined {
    const list = props.exceptions;
    return list[Math.min(index(), list.length - 1)];
  }
  function at(): number {
    return Math.min(index(), props.exceptions.length - 1);
  }
  function open(location: SourceLocation | undefined): void {
    if (location !== undefined) props.onOpenLocation?.(location);
  }

  return (
    <Show when={errors().length > 0 || props.exceptions.length > 0}>
      <div class={arc(cls().root, props.class, props.className)} data-slot="preview-overlay">
        <section
          class={cls().card}
          role="alertdialog"
          aria-label={errors().length > 0 ? messages().buildFailed : (current()?.title ?? "")}
          data-slot="preview-overlay-card"
        >
          <div class={cls().head}>
            <CircleX class={cls().icon} aria-hidden="true" />
            <h2 class={cls().title} data-slot="preview-overlay-title">
              {errors().length > 0 ? messages().buildFailed : current()?.title}
            </h2>
            <Show when={errors().length === 0 && props.exceptions.length > 1}>
              <IconButton
                label={messages().previous}
                size="xs"
                isDisabled={at() <= 0}
                onPress={() => setIndex(Math.max(0, at() - 1))}
              >
                <ChevronLeft />
              </IconButton>
              <span class={cls().position} data-slot="preview-overlay-position">
                {messages().position(at() + 1, props.exceptions.length)}
              </span>
              <IconButton
                label={messages().next}
                size="xs"
                isDisabled={at() >= props.exceptions.length - 1}
                onPress={() => setIndex(at() + 1)}
              >
                <ChevronRight />
              </IconButton>
            </Show>
            <Show
              when={
                props.onOpenLocation !== undefined &&
                errors().length === 0 &&
                current()?.location !== undefined
              }
            >
              <Button
                size="sm"
                variant="outline"
                data-slot="preview-overlay-open"
                onPress={() => open(current()?.location)}
              >
                {messages().openInEditor}
              </Button>
            </Show>
            <IconButton
              label={messages().dismiss}
              size="xs"
              data-slot="preview-overlay-dismiss"
              onPress={() => {
                setIndex(0);
                props.onDismiss();
              }}
            >
              <X />
            </IconButton>
          </div>
          <Show
            when={errors().length === 0}
            fallback={
              <div class={cls().problems}>
                <For each={errors()}>
                  {(problem: Problem) => (
                    <div class={arc(layout.column, gap[2])}>
                      <pre class={cls().message}>{problem.message}</pre>
                      <StackTrace
                        frames={[problemFrame(problem, props.source?.(problem.location.uri))]}
                        title={`${problem.location.uri}:${String(problem.location.line)}:${String(problem.location.column ?? 1)}`}
                        onOpenFrame={
                          props.onOpenLocation === undefined
                            ? undefined
                            : (frame) => open(locationOf(frame))
                        }
                      />
                    </div>
                  )}
                </For>
              </div>
            }
          >
            <Show when={current()}>
              {(exception) => (
                <>
                  <pre class={cls().message} data-slot="preview-overlay-message">
                    {exception().message}
                  </pre>
                  <Show when={exception().frames.length > 0}>
                    <StackTrace
                      frames={exception().frames}
                      title={messages().stack}
                      inAppOnlyDefault
                      onOpenFrame={
                        props.onOpenLocation === undefined
                          ? undefined
                          : (frame) => open(locationOf(frame))
                      }
                    />
                  </Show>
                </>
              )}
            </Show>
          </Show>
        </section>
      </div>
    </Show>
  );
}

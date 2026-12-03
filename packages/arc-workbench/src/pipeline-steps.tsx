import { For, Show, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ChevronRight } from "@barqjs/lucide/icons/chevron-right";
import { CircleCheck } from "@barqjs/lucide/icons/circle-check";
import { CircleDashed } from "@barqjs/lucide/icons/circle-dashed";
import { CircleSlash } from "@barqjs/lucide/icons/circle-slash";
import { CircleX } from "@barqjs/lucide/icons/circle-x";
import { Spinner } from "@barqjs/ui/spinner";
import { tokens } from "@barqjs/ui/theme/tokens";

import { CopyButton, type Customisable, EmptyState, Status, parts } from "@barqjs/arc";
import {
  arcLayer as arc,
  bg,
  edge,
  expandChevron,
  fg,
  focus,
  gap,
  glyph,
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
import { AnsiText, ansiColours } from "./console-log.tsx";

export type PipelineStepStatus =
  | "queued"
  | "running"
  | "success"
  | "failed"
  | "skipped"
  | "cancelled";
export type LogStreamState = "connecting" | "live" | "closed" | "error";

export interface PipelineStep {
  id: string;
  name: string;
  status: PipelineStepStatus;
  /** Formatted duration (e.g. "12.4s", "1m 04s"). */
  duration?: string;
  /** Optional raw or ANSI-colored log lines for this step. */
  logs?: readonly string[];
}

export const pipelineStepsStyles = variants({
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
    step: arc(layout.column, { "& + &": { borderBlockStart: `1px solid ${tokens.border}` } }),
    trigger: arc(
      layout.row,
      gap[2],
      bg.transparent,
      edge.none,
      focus.inset,
      interaction.pressable,
      place.paddedBar,
      {
        width: "100%",
        paddingBlock: space.x2_5,
        textAlign: "start",
        ":hover": { backgroundColor: "color-mix(in oklab, var(--muted) 45%, transparent)" },
      },
    ),
    chevron: arc(expandChevron, layout.noShrink, square.x4, fg.muted),
    statusIcon: arc(layout.noShrink, glyph.md, fg.tone),
    stepIndex: arc(type.meta, type.numeric, layout.noShrink),
    stepName: arc(type.label, layout.grow, layout.minZero, truncate),
    duration: arc(type.meta, type.numeric, layout.noShrink),
    logPane: arc(surface.sunken, edge.top, layout.column, { maxHeight: "22rem" }),
    logToolbar: arc(layout.row, layout.between, edge.bottom, place.paddedStrip),
    logScroll: arc(layout.scrollBlock, type.mono, type.xs, ansiColours, {
      paddingBlock: space.x2,
      paddingInline: space.x3,
    }),
    logLine: arc(layout.row, gap[3], { lineHeight: "1.5" }),
    lineNum: arc(fg.faint, type.numeric, layout.noShrink, {
      minWidth: "2.25rem",
      textAlign: "end",
      userSelect: "none",
    }),
    lineText: arc(type.written, layout.minZero),
  },
  variants: {
    status: {
      queued: { statusIcon: tone.neutral },
      running: { statusIcon: tone.info },
      success: { statusIcon: tone.success },
      failed: { statusIcon: tone.danger },
      skipped: { statusIcon: tone.neutral },
      cancelled: { statusIcon: tone.warning },
    },
  },
  defaults: { status: "queued" },
});

export type PipelineStepsSlots = ReturnType<typeof pipelineStepsStyles>;

export interface PipelineStepsProps extends Customisable<PipelineStepsSlots> {
  steps: readonly PipelineStep[];
  title?: string;
  /** Optional live log stream status badge in the header. */
  stream?: LogStreamState;
  /** Step IDs expanded initially (defaults to auto-expanding failed or running steps). */
  defaultExpanded?: readonly string[];
  emptyTitle?: string;
  id?: string;
}

interface StepGlyphProps {
  status: PipelineStepStatus;
}

function StepGlyph(props: StepGlyphProps) {
  return (
    <Show
      when={props.status === "running"}
      fallback={
        <Show
          when={props.status === "success"}
          fallback={
            <Show
              when={props.status === "failed"}
              fallback={
                <Show
                  when={props.status === "skipped" || props.status === "cancelled"}
                  fallback={<CircleDashed aria-hidden="true" />}
                >
                  <CircleSlash aria-hidden="true" />
                </Show>
              }
            >
              <CircleX aria-hidden="true" />
            </Show>
          }
        >
          <CircleCheck aria-hidden="true" />
        </Show>
      }
    >
      <Spinner />
    </Show>
  );
}

/**
 * Collapsible CI job / deployment stage runner with per-step status icons,
 * execution duration, live stream indicator, and expandable ANSI-aware line
 * numbered logs with clipboard copy.
 */
export function PipelineSteps(props: PipelineStepsProps) {
  function initialExpanded(): ReadonlySet<string> {
    if (props.defaultExpanded !== undefined) return new Set(props.defaultExpanded);
    const auto = props.steps
      .filter((s) => s.status === "failed" || s.status === "running")
      .map((s) => s.id);
    return new Set(auto);
  }

  const [expanded, setExpanded] = createSignal<ReadonlySet<string>>(initialExpanded(), {
    ownedWrite: true,
  });

  function baseCls(): PipelineStepsSlots {
    return parts(pipelineStepsStyles(), props.classes);
  }

  function toggle(id: string): void {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function streamTone(): "info" | "success" | "neutral" | "danger" {
    switch (props.stream) {
      case "live":
        return "success";
      case "connecting":
        return "info";
      case "error":
        return "danger";
      default:
        return "neutral";
    }
  }

  return (
    <Show
      when={props.steps.length > 0}
      fallback={<EmptyState placement="section" heading={props.emptyTitle ?? "No steps"} />}
    >
      <section
        id={props.id}
        class={arc(baseCls().root, props.class, props.className)}
        data-slot="pipeline-steps"
      >
        <Show when={props.title !== undefined || props.stream !== undefined}>
          <header class={baseCls().header}>
            <span class={baseCls().title}>{props.title ?? "Steps"}</span>
            <Show when={props.stream !== undefined}>
              <Status tone={streamTone()} pulse={props.stream === "live"}>
                {props.stream === "live"
                  ? "Live"
                  : props.stream === "connecting"
                    ? "Connecting"
                    : props.stream === "error"
                      ? "Disconnected"
                      : "Completed"}
              </Status>
            </Show>
          </header>
        </Show>

        <ol class={baseCls().list}>
          <For each={props.steps}>
            {(step, index) => {
              function rowCls(): PipelineStepsSlots {
                return parts(pipelineStepsStyles({ status: step.status }), props.classes);
              }
              function hasLogs(): boolean {
                return (step.logs?.length ?? 0) > 0;
              }
              function isOpen(): boolean {
                return hasLogs() && expanded().has(step.id);
              }
              return (
                <li class={rowCls().step} data-slot="pipeline-step" data-status={step.status}>
                  <button
                    type="button"
                    class={rowCls().trigger}
                    aria-expanded={hasLogs() ? isOpen() : undefined}
                    data-open={isOpen() ? "" : undefined}
                    disabled={!hasLogs()}
                    onClick={() => {
                      if (hasLogs()) toggle(step.id);
                    }}
                  >
                    <Show
                      when={hasLogs()}
                      fallback={<span class={arc(layout.noShrink, square.x4)} aria-hidden="true" />}
                    >
                      <ChevronRight class={rowCls().chevron} aria-hidden="true" />
                    </Show>
                    <span class={rowCls().statusIcon}>
                      <StepGlyph status={step.status} />
                    </span>
                    <span class={rowCls().stepIndex}>{`${String(index() + 1)}.`}</span>
                    <span class={rowCls().stepName}>{step.name}</span>
                    <Show when={step.duration !== undefined}>
                      <span class={rowCls().duration}>{step.duration}</span>
                    </Show>
                  </button>

                  <Show when={isOpen()}>
                    <div class={rowCls().logPane} data-slot="pipeline-step-logs">
                      <div class={rowCls().logToolbar}>
                        <span class={rowCls().duration}>
                          {(step.logs?.length ?? 0) === 1
                            ? "1 line"
                            : `${String(step.logs?.length ?? 0)} lines`}
                        </span>
                        <CopyButton
                          value={(step.logs ?? []).join("\n")}
                          label={`Copy logs for ${step.name}`}
                        />
                      </div>
                      <div class={rowCls().logScroll} dir="ltr">
                        <For each={step.logs ?? []}>
                          {(line, lineIdx) => (
                            <div class={rowCls().logLine}>
                              <span class={rowCls().lineNum}>{String(lineIdx() + 1)}</span>
                              <span class={rowCls().lineText}>
                                <AnsiText text={line || " "} />
                              </span>
                            </div>
                          )}
                        </For>
                      </div>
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

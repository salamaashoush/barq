import { type Child, For, Show, createEffect, createSignal, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ChevronRight } from "@barqjs/lucide/icons/chevron-right";
import { CircleCheck } from "@barqjs/lucide/icons/circle-check";
import { CircleDashed } from "@barqjs/lucide/icons/circle-dashed";
import { CircleSlash } from "@barqjs/lucide/icons/circle-slash";
import { CircleX } from "@barqjs/lucide/icons/circle-x";
import { on } from "@barqjs/ui/conditions";
import { Spinner } from "@barqjs/ui/spinner";
import { tokens } from "@barqjs/ui/theme/tokens";

import {
  CopyButton,
  type Customisable,
  EmptyState,
  type SourceLocation,
  Status,
  documentName,
  parts,
  positionText,
} from "@barqjs/arc";
import {
  arcLayer as arc,
  bg,
  control,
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
  rhythm,
  rounded,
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

/** Where a step ran: one chain of several, one region, one host. */
export interface PipelineTarget {
  id: string;
  label: string;
  status: PipelineStepStatus;
  /** The status in the domain's word: "Installed", "Refused". */
  outcome?: string;
  /** What happened there, on one line. */
  detail?: string;
  /** What it cost: "1,234 gas". */
  cost?: string;
  /** The source line it points at: a refusal's, a failure's. */
  location?: SourceLocation;
}

export interface PipelineStep {
  id: string;
  name: string;
  status: PipelineStepStatus;
  /** Before the name: what kind of step it is. */
  icon?: Child;
  /** The status in the domain's word: "Planned", "Upgraded". */
  outcome?: string;
  /** What it did, on one line after its name. */
  detail?: string;
  cost?: string;
  location?: SourceLocation;
  /** Formatted duration (e.g. "12.4s", "1m 04s"). */
  duration?: string;
  /** Optional raw or ANSI-colored log lines for this step. */
  logs?: readonly string[];
  /**
   * The step on each target, open under it only when they disagree or one
   * failed, unless the reader opened or closed it.
   */
  targets?: readonly PipelineTarget[];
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
    list: arc(plainList, layout.column, layout.container),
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
    chevron: arc(expandChevron, layout.noShrink, fg.muted, {
      inlineSize: rhythm.icon,
      blockSize: rhythm.icon,
    }),
    statusIcon: arc(layout.noShrink, glyph.md, fg.tone),
    stepIndex: arc(type.meta, type.numeric, layout.noShrink),
    // A narrow side bar gives up the name's and the detail's width, never a
    // number's: under the container's `md` step the detail and the cost move
    // to a line of their own under the name.
    text: arc(layout.row, gap[2], layout.grow, layout.minZero, {
      [on.cqBelowMd]: { flexDirection: "column", alignItems: "stretch", gap: "0px" },
    }),
    stepName: arc(type.label, truncate, layout.minZero, {
      flex: "1 1 auto",
      minInlineSize: "min(12ch, 40%)",
      [on.cqBelowMd]: { minInlineSize: "0px" },
    }),
    meta: arc(layout.row, gap[2], layout.minZero, { flex: "0 1000 auto" }),
    duration: arc(type.meta, type.numeric, layout.noShrink),
    logPane: arc(surface.sunken, edge.top, layout.column, { maxHeight: "22rem" }),
    logToolbar: arc(layout.row, layout.between, edge.bottom, place.paddedStrip),
    logScroll: arc(layout.scrollBlock, type.mono, type.xs, ansiColours, {
      paddingBlock: space.x2,
      paddingInline: rhythm.inset,
    }),
    logLine: arc(layout.row, gap[3], { lineHeight: "1.5" }),
    lineNum: arc(fg.faint, type.numeric, layout.noShrink, {
      minWidth: "2.25rem",
      textAlign: "end",
      userSelect: "none",
    }),
    lineText: arc(type.written, layout.minZero),
    stepIcon: arc(layout.inlineCentre, layout.noShrink, fg.muted, glyph.sm),
    detail: arc(type.meta, fg.muted, truncate, layout.minZero, {
      flex: "0 1 auto",
      [on.cqBelowMd]: { flexGrow: "1" },
    }),
    cost: arc(type.meta, type.numeric, fg.muted, layout.noShrink, layout.nowrap),
    outcome: arc(type.meta, layout.noShrink, layout.nowrap),
    targets: arc(plainList, layout.column, { paddingBlockEnd: space.x1 }),
    target: arc(layout.row, gap[2], {
      minBlockSize: rhythm.row,
      paddingInlineStart: "calc(var(--spacing) * 12)",
      paddingInlineEnd: space.x3,
      [on.cqBelowMd]: { flexWrap: "wrap", rowGap: "0px" },
    }),
    // Under the label, past its glyph, once the row is too narrow for both.
    targetNote: arc(layout.row, gap[2], layout.grow, layout.minZero, {
      flexBasis: "0px",
      [on.cqBelowMd]: {
        order: "1",
        flexBasis: "100%",
        paddingInlineStart: `calc(${space.x3_5} + ${space.x2})`,
      },
    }),
    targetIcon: arc(layout.inlineCentre, layout.noShrink, glyph.sm, fg.tone),
    targetLabel: arc(type.meta, layout.noShrink, { minInlineSize: "4.5rem" }),
    location: arc(
      control.bare,
      type.meta,
      fg.muted,
      rounded.xs,
      focus.visible,
      interaction.hoverText,
      {
        textDecorationLine: "underline",
        textDecorationColor: "color-mix(in oklab, currentColor 40%, transparent)",
        flexShrink: "0",
      },
    ),
  },
  variants: {
    flush: {
      true: {
        // In a pane a step is a row: a row tall, its chevron on the inset, and
        // what it targets under its name, past the chevron and the status.
        root: arc(edge.none, { borderRadius: "0px", boxShadow: "none" }),
        step: arc({ "& + &": { borderBlockStartWidth: "0px" } }),
        trigger: arc({
          gap: rhythm.gap,
          minBlockSize: rhythm.row,
          paddingInline: rhythm.inset,
          paddingBlock: "0px",
        }),
        target: arc({
          paddingInlineStart: `calc(${rhythm.inset} + (${rhythm.icon} + ${rhythm.gap}) * 2)`,
          paddingInlineEnd: rhythm.inset,
        }),
      },
      false: {},
    },
    status: {
      queued: { statusIcon: tone.neutral },
      running: { statusIcon: tone.info },
      success: { statusIcon: tone.success },
      failed: { statusIcon: tone.danger },
      skipped: { statusIcon: tone.neutral },
      cancelled: { statusIcon: tone.warning },
    },
  },
  defaults: { status: "queued", flush: false },
});

export type PipelineStepsSlots = ReturnType<typeof pipelineStepsStyles>;

export interface PipelineStepsProps extends Customisable<PipelineStepsSlots> {
  /** Kept by `id` across runs: a step keeps its row and whether it is open. */
  steps: readonly PipelineStep[];
  title?: string;
  /** A running step shows it is busy only once it runs this long, so a quick one never flashes. @default 0 */
  busyAfter?: number;
  /** A step's or a target's source link was chosen. */
  onOpenLocation?: (location: SourceLocation) => void;
  /** Drawn without its card's edge, inside a side bar or a panel. @default false */
  flush?: boolean;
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

interface LocationLinkProps {
  location: SourceLocation;
  classes: PipelineStepsSlots;
}

/** Whether a step's targets disagree, or one of them failed: then they show open. */
function disagrees(step: PipelineStep): boolean {
  const targets = step.targets ?? [];
  if (targets.some((target) => target.status === "failed")) return true;
  return new Set(targets.map((target) => `${target.status}\0${target.outcome ?? ""}`)).size > 1;
}

function locationText(location: SourceLocation): string {
  return `${documentName(location.uri)}:${positionText(location)}`;
}

/**
 * Steps of a job or a deploy plan, in order: each with its status, its
 * outcome in the domain's word, what it cost and how long it took, its logs
 * (ANSI-aware, numbered, copied whole) and the step on each target it ran
 * on, such as each chain of a network.
 *
 * ```tsx
 * <PipelineSteps
 *   steps={[{ id: "coin.pact", name: "coin.pact", status: "success", outcome: "Installed",
 *     targets: [{ id: "0", label: "Chain 0", status: "success", cost: "812 gas" }] }]}
 *   busyAfter={200}
 *   onOpenLocation={(location) => docs.open(location.uri, { at: location })}
 * />
 * ```
 *
 * A step keeps its row, and the reader's opening and closing of it, across
 * runs. Its targets show open on their own only when they disagree or one
 * failed; a running step looks busy only after `busyAfter`, so a run that
 * ends quickly does not flash.
 */
export function PipelineSteps(props: PipelineStepsProps) {
  const [toggled, setToggled] = createSignal<ReadonlyMap<string, boolean>>(
    new Map((props.defaultExpanded ?? []).map((id) => [id, true])),
    { ownedWrite: true },
  );

  function baseCls(): PipelineStepsSlots {
    return parts(pipelineStepsStyles({ flush: props.flush }), props.classes);
  }

  function opensItself(step: PipelineStep): boolean {
    if (props.defaultExpanded !== undefined) return false;
    if ((step.logs?.length ?? 0) > 0 && (step.status === "failed" || step.status === "running")) {
      return true;
    }
    return disagrees(step);
  }

  function isOpen(step: PipelineStep): boolean {
    return toggled().get(step.id) ?? opensItself(step);
  }

  function toggle(step: PipelineStep): void {
    setToggled(new Map([...untrack(toggled), [step.id, !untrack(() => isOpen(step))]]));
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

  function LocationLink(link: LocationLinkProps) {
    return (
      <Show when={props.onOpenLocation !== undefined} fallback={null}>
        <button
          type="button"
          class={link.classes.location}
          data-slot="pipeline-location"
          onClick={(event: MouseEvent) => {
            event.stopPropagation();
            props.onOpenLocation?.(link.location);
          }}
        >
          {locationText(link.location)}
        </button>
      </Show>
    );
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
          <For each={props.steps} keyed={(step: PipelineStep) => step.id}>
            {(step: () => PipelineStep, index: () => number) => {
              function rowCls(): PipelineStepsSlots {
                return parts(
                  pipelineStepsStyles({ status: step().status, flush: props.flush }),
                  props.classes,
                );
              }
              function hasLogs(): boolean {
                return (step().logs?.length ?? 0) > 0;
              }
              function hasTargets(): boolean {
                return (step().targets?.length ?? 0) > 0;
              }
              function opens(): boolean {
                return hasLogs() || hasTargets();
              }
              function open(): boolean {
                return opens() && isOpen(step());
              }
              const [busy, setBusy] = createSignal(false, { ownedWrite: true });
              createEffect(
                () => step().status === "running",
                (running) => {
                  if (!running) {
                    setBusy(false);
                    return undefined;
                  }
                  const after = props.busyAfter ?? 0;
                  if (after <= 0) {
                    setBusy(true);
                    return undefined;
                  }
                  const timer = setTimeout(() => setBusy(true), after);
                  return () => clearTimeout(timer);
                },
              );
              function shownStatus(): PipelineStepStatus {
                return step().status === "running" && !busy() ? "queued" : step().status;
              }
              return (
                <li class={rowCls().step} data-slot="pipeline-step" data-status={step().status}>
                  <button
                    type="button"
                    class={rowCls().trigger}
                    aria-expanded={opens() ? open() : undefined}
                    data-open={open() ? "" : undefined}
                    disabled={!opens()}
                    onClick={() => {
                      if (opens()) toggle(step());
                    }}
                  >
                    <Show
                      when={opens()}
                      fallback={<span class={arc(layout.noShrink, square.x4)} aria-hidden="true" />}
                    >
                      <ChevronRight class={rowCls().chevron} aria-hidden="true" />
                    </Show>
                    <span class={rowCls().statusIcon}>
                      <StepGlyph status={shownStatus()} />
                    </span>
                    <span class={rowCls().stepIndex}>{`${String(index() + 1)}.`}</span>
                    <Show when={step().icon !== undefined}>
                      <span class={rowCls().stepIcon} aria-hidden="true">
                        {step().icon}
                      </span>
                    </Show>
                    <span class={rowCls().text} data-slot="pipeline-step-text">
                      <span class={rowCls().stepName} title={step().name}>
                        {step().name}
                      </span>
                      <Show when={step().detail !== undefined || step().cost !== undefined}>
                        <span class={rowCls().meta} data-slot="pipeline-step-meta">
                          <Show when={step().detail}>
                            {(detail: () => string) => (
                              <span class={rowCls().detail} title={detail()}>
                                {detail()}
                              </span>
                            )}
                          </Show>
                          <Show when={step().cost}>
                            {(cost: () => string) => (
                              <span class={rowCls().cost} data-slot="pipeline-step-cost">
                                {cost()}
                              </span>
                            )}
                          </Show>
                        </span>
                      </Show>
                    </span>
                    <Show when={step().outcome}>
                      {(outcome: () => string) => (
                        <span class={rowCls().outcome} data-slot="pipeline-step-outcome">
                          {outcome()}
                        </span>
                      )}
                    </Show>
                    <Show when={step().duration !== undefined}>
                      <span class={rowCls().duration}>{step().duration}</span>
                    </Show>
                  </button>
                  <Show when={step().location}>
                    {(location: () => SourceLocation) => (
                      <LocationLink location={location()} classes={rowCls()} />
                    )}
                  </Show>

                  <Show when={open() && hasTargets()}>
                    <ul class={rowCls().targets} data-slot="pipeline-targets">
                      <For
                        each={step().targets ?? []}
                        keyed={(target: PipelineTarget) => target.id}
                      >
                        {(target: () => PipelineTarget) => {
                          function targetCls(): PipelineStepsSlots {
                            return parts(
                              pipelineStepsStyles({ status: target().status, flush: props.flush }),
                              props.classes,
                            );
                          }
                          return (
                            <li
                              class={targetCls().target}
                              data-slot="pipeline-target"
                              data-status={target().status}
                            >
                              <span class={targetCls().targetIcon}>
                                <StepGlyph status={target().status} />
                              </span>
                              <span class={targetCls().targetLabel}>{target().label}</span>
                              <span class={targetCls().targetNote} data-slot="pipeline-target-note">
                                <span class={targetCls().detail} title={target().detail}>
                                  {target().detail ?? ""}
                                </span>
                                <Show when={target().location}>
                                  {(location: () => SourceLocation) => (
                                    <LocationLink location={location()} classes={targetCls()} />
                                  )}
                                </Show>
                              </span>
                              <Show when={target().cost}>
                                {(cost: () => string) => (
                                  <span class={targetCls().cost} data-slot="pipeline-target-cost">
                                    {cost()}
                                  </span>
                                )}
                              </Show>
                              <Show when={target().outcome}>
                                {(outcome: () => string) => (
                                  <span class={targetCls().outcome}>{outcome()}</span>
                                )}
                              </Show>
                            </li>
                          );
                        }}
                      </For>
                    </ul>
                  </Show>

                  <Show when={open() && hasLogs()}>
                    <div class={rowCls().logPane} data-slot="pipeline-step-logs">
                      <div class={rowCls().logToolbar}>
                        <span class={rowCls().duration}>
                          {(step().logs?.length ?? 0) === 1
                            ? "1 line"
                            : `${String(step().logs?.length ?? 0)} lines`}
                        </span>
                        <CopyButton
                          value={(step().logs ?? []).join("\n")}
                          label={`Copy logs for ${step().name}`}
                        />
                      </div>
                      <div class={rowCls().logScroll} dir="ltr">
                        <For each={step().logs ?? []}>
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

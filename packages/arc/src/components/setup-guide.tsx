import { type Child, For, Show, children, createSignal, createUniqueId } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { numberFormatter } from "@barqjs/aria/i18n";
import { Check } from "@barqjs/lucide/icons/check";
import { ChevronDown } from "@barqjs/lucide/icons/chevron-down";
import { Minus } from "@barqjs/lucide/icons/minus";
import { Button } from "@barqjs/ui/button";
import { on } from "@barqjs/ui/conditions";
import { Progress } from "@barqjs/ui/progress";
import { tokens } from "@barqjs/ui/theme/tokens";

import { arcLayer as arc } from "../layer.ts";
import { Given } from "../lib/given.tsx";
import { type Customisable, parts } from "../lib/parts.ts";
import {
  bg,
  edge,
  fg,
  focus,
  gap,
  glyph,
  interaction,
  layout,
  motion,
  place,
  plainList,
  rounded,
  space,
  square,
  surface,
  tone,
  type,
} from "../style/index.ts";

export interface SetupGuideStep {
  id: string;
  title: string;
  /** Short sentence explaining what the step does and why it matters. */
  description?: Child;
  done: boolean;
  /** Worth doing, though setup counts as complete without it. */
  optional?: boolean;
  /** The workspace marked this step as not needed. */
  skipped?: boolean;
  /** Whether the user can mark this step as not needed. */
  skippable?: boolean;
  /** Action button or link rendered on the step row (e.g. a `<Button>` or router `<Link>`). */
  action?: Child;
  /** Shown when a link/action isn't available to the current user (e.g. "Ask an admin"). */
  note?: Child;
  /** Optional expandable inline content (quickstart form, CLI snippet tabs, etc.). */
  content?: Child;
}

export const setupGuideStyles = variants({
  slots: {
    root: arc(surface.card, layout.column, { overflow: "hidden" }),
    header: arc(layout.column, gap[3], edge.bottom, place.paddedBar, place.paddedBlockLg),
    headerRow: arc(layout.row, layout.between, layout.wrap, gap[3]),
    headingGroup: arc(layout.column, gap[0.5], layout.minZero),
    title: arc(type.subheading, type.strong),
    progressText: arc(type.meta, type.numeric),
    progressBar: arc({ height: space.x1_5 }),
    list: arc(plainList, layout.column),
    item: arc(layout.column, { "& + &": { borderBlockStart: `1px solid ${tokens.border}` } }),
    row: arc(place.paddedBar, place.paddedBlockLg, layout.gridRow, gap.col3, gap.row2, {
      gridTemplateColumns: "auto minmax(0, 1fr) auto",
      [on.belowSm]: {
        gridTemplateColumns: "auto minmax(0, 1fr)",
        alignItems: "start",
      },
    }),
    mark: arc(
      layout.centre,
      layout.noShrink,
      rounded.full,
      square.x6,
      type.xs,
      type.strong,
      glyph.sm,
      edge.all,
      { [on.belowSm]: { marginBlockStart: space.x0_5 } },
    ),
    body: arc(layout.column, gap[0.5], layout.minZero),
    stepTitle: arc(type.label),
    stepDesc: arc(type.meta),
    stepNote: arc(type.meta),
    actions: arc(layout.row, layout.wrap, gap[2], layout.noShrink, {
      "&:empty": { display: "none" },
      [on.belowSm]: { gridColumn: "2" },
    }),
    expandButton: arc(
      layout.inlineRow,
      gap[1],
      type.xs,
      fg.muted,
      bg.transparent,
      edge.none,
      rounded.sm,
      focus.visible,
      interaction.pressable,
      interaction.hoverText,
      glyph.sm,
      { paddingBlock: space.x1, paddingInline: space.x1_5 },
    ),
    chevron: arc(motion.transform, square.x3_5, layout.noShrink, {
      '[aria-expanded="true"] > &': { rotate: "180deg" },
    }),
    content: arc(surface.sunken, edge.top, place.paddedBar, { paddingBlock: space.x4 }),
    footer: arc(edge.top, place.paddedBar, place.paddedBlockLg),
  },
  variants: {
    state: {
      done: {
        mark: arc(tone.success, bg.tone, fg.tone, edge.none),
        stepTitle: arc(fg.muted),
      },
      skipped: {
        mark: arc(bg.muted, fg.faint, edge.none),
        stepTitle: arc(fg.muted),
      },
      next: {
        mark: arc(bg.primary, fg.onPrimary, edge.none),
      },
      upcoming: {
        mark: arc(bg.muted, fg.muted),
      },
    },
  },
  defaults: { state: "upcoming" },
});

export type SetupGuideSlots = ReturnType<typeof setupGuideStyles>;

export interface SetupGuideProps extends Customisable<SetupGuideSlots> {
  title: Child;
  steps: readonly SetupGuideStep[];
  /** Shown under the title once every required step is done or skipped. */
  finishedText?: Child;
  /** Label for the dismiss button shown once setup is complete. @default "Dismiss" */
  dismissLabel?: string;
  /** Dismisses the guide; offered once all required steps are done or skipped. */
  onDismiss?: () => void;
  dismissing?: boolean;
  /** Toggles whether a skippable step is marked not needed. */
  onSkip?: (stepId: string, skip: boolean) => void;
  /** Step ID whose skip toggle is currently saving. */
  skippingId?: string | null;
  /** Label for skipping an optional/skippable step. @default "Not needed" */
  skipLabel?: string;
  /** Label for restoring a skipped step. @default "Undo skip" */
  unskipLabel?: string;
  /** Step ID expanded by default when steps provide inline `content`. */
  defaultExpanded?: string;
  /** Optional footer slot below the checklist. */
  children?: Child;
  id?: string;
}

function isSettled(step: SetupGuideStep): boolean {
  return step.done || step.skipped === true;
}

/**
 * A data-driven onboarding checklist card: each step reflects live workspace
 * progress, highlights the next step to complete, supports optional/skippable
 * steps and inline expandable instructions, and offers dismissal once all
 * required steps are settled.
 */
export function SetupGuide(props: SetupGuideProps) {
  const format = numberFormatter();
  const headingId = createUniqueId();
  const finishedText = children(() => props.finishedText);
  const [expanded, setExpanded] = createSignal<string | undefined>(props.defaultExpanded, {
    ownedWrite: true,
  });

  function baseCls(): SetupGuideSlots {
    return parts(setupGuideStyles(), props.classes);
  }

  function settledCount(): number {
    return props.steps.filter(isSettled).length;
  }

  function complete(): boolean {
    return props.steps.every((step) => isSettled(step) || step.optional === true);
  }

  function nextId(): string | undefined {
    return (
      props.steps.find((step) => !isSettled(step) && step.optional !== true)?.id ??
      props.steps.find((step) => !isSettled(step))?.id
    );
  }

  function percent(): number {
    if (props.steps.length === 0) return 100;
    return Math.round((settledCount() / props.steps.length) * 100);
  }

  function stepState(step: SetupGuideStep): "done" | "skipped" | "next" | "upcoming" {
    if (step.done) return "done";
    if (step.skipped === true) return "skipped";
    if (step.id === nextId()) return "next";
    return "upcoming";
  }

  function toggleExpand(id: string): void {
    setExpanded((prev) => (prev === id ? undefined : id));
  }

  return (
    <section
      id={props.id}
      aria-labelledby={headingId}
      class={arc(baseCls().root, props.class, props.className)}
      data-slot="setup-guide"
      data-complete={complete() ? "" : undefined}
    >
      <header class={baseCls().header} data-slot="setup-guide-header">
        <div class={baseCls().headerRow}>
          <div class={baseCls().headingGroup}>
            <h2 id={headingId} class={baseCls().title}>
              {props.title}
            </h2>
            <p class={baseCls().progressText}>
              <Show
                when={complete() && !finishedText.isEmpty()}
                fallback={`${format().format(settledCount())} of ${format().format(props.steps.length)} completed`}
              >
                {finishedText()}
              </Show>
            </p>
          </div>
          <Show when={complete() && props.onDismiss !== undefined}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={props.dismissing === true}
              onPress={() => props.onDismiss?.()}
            >
              {props.dismissLabel ?? "Dismiss"}
            </Button>
          </Show>
        </div>
        <Progress class={baseCls().progressBar} value={percent()} aria-label="Setup progress" />
      </header>

      <ol class={baseCls().list} data-slot="setup-guide-list">
        <For each={props.steps}>
          {(step, index) => {
            function rowCls(): SetupGuideSlots {
              return parts(setupGuideStyles({ state: stepState(step) }), props.classes);
            }
            function isOpen(): boolean {
              return expanded() === step.id;
            }
            return (
              <li class={rowCls().item} data-slot="setup-guide-item" data-state={stepState(step)}>
                <div class={rowCls().row}>
                  <span class={rowCls().mark} aria-hidden="true">
                    <Show
                      when={step.done}
                      fallback={
                        <Show when={step.skipped === true} fallback={format().format(index() + 1)}>
                          <Minus />
                        </Show>
                      }
                    >
                      <Check />
                    </Show>
                  </span>

                  <div class={rowCls().body}>
                    <span class={rowCls().stepTitle}>{step.title}</span>
                    <Show when={step.description !== undefined}>
                      <span class={rowCls().stepDesc}>{step.description}</span>
                    </Show>
                    <Show when={step.note !== undefined}>
                      <span class={rowCls().stepNote}>{step.note}</span>
                    </Show>
                  </div>

                  <div class={rowCls().actions}>
                    <Show when={step.content !== undefined}>
                      <button
                        type="button"
                        class={rowCls().expandButton}
                        aria-expanded={isOpen()}
                        data-open={isOpen() ? "" : undefined}
                        onClick={() => toggleExpand(step.id)}
                      >
                        <span>{isOpen() ? "Hide details" : "Details"}</span>
                        <ChevronDown class={rowCls().chevron} aria-hidden="true" />
                      </button>
                    </Show>
                    <Show
                      when={
                        props.onSkip !== undefined &&
                        !step.done &&
                        (step.skippable === true || step.skipped === true)
                      }
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={props.skippingId === step.id}
                        onPress={() => props.onSkip?.(step.id, step.skipped !== true)}
                      >
                        {step.skipped === true
                          ? (props.unskipLabel ?? "Undo skip")
                          : (props.skipLabel ?? "Not needed")}
                      </Button>
                    </Show>
                    <Show when={step.action !== undefined}>{step.action}</Show>
                  </div>
                </div>

                <Show when={step.content !== undefined && isOpen()}>
                  <div class={rowCls().content} data-slot="setup-guide-content">
                    {step.content}
                  </div>
                </Show>
              </li>
            );
          }}
        </For>
      </ol>

      <Given part={props.children}>
        {(footer) => (
          <div class={baseCls().footer} data-slot="setup-guide-footer">
            {footer()}
          </div>
        )}
      </Given>
    </section>
  );
}

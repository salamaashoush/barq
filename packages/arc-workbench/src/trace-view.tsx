import { createMemo } from "@barqjs/core";
import { variants } from "@barqjs/css";
import type { Key } from "@barqjs/aria/collections";

import {
  type Customisable,
  EmptyState,
  type InspectedValue,
  type SourceLocation,
  StatusIcon,
  type Tone,
  type TreeNode,
  TreeView,
  inspectedJson,
  parts,
  useArcMessages,
} from "@barqjs/arc";
import { arcLayer as arc, layout, rounded, space, tone as tones, type } from "@barqjs/arc/style";
import * as english from "@barqjs/arc/english";
import { centeredEmptyState } from "./panel-empty.ts";

const WORDS = {
  trace: english.trace,
  traceEmpty: english.traceEmpty,
  runFailed: english.runFailed,
};

/** One step of a run: a call, a witness, an assertion, an event, a ledger write. */
export interface TraceStep {
  id: string;
  /** What sort of step, its chip at the row's start: `"call"`, `"event"`, `"gas"`. */
  kind: string;
  /** What happened, in the domain's words. */
  text: string;
  /** What it returned or carried, shown after the text. */
  value?: InspectedValue;
  /** At the row's end: a duration, a gas count. */
  detail?: string;
  /** A failed step is marked so, wherever it is in the tree. */
  failed?: boolean;
  /** Where in the source it happened; choosing the step goes there. */
  location?: SourceLocation;
  children?: readonly TraceStep[];
}

/** How a kind of step looks: its chip's words and tone. */
export interface TraceKind {
  label?: string;
  tone?: Tone;
}

export const traceViewStyles = variants({
  slots: {
    root: arc(layout.column, layout.minZero),
    kind: arc(type.mono, rounded.sm, layout.noShrink, tones.neutral, {
      fontSize: "0.6875rem",
      lineHeight: "1rem",
      paddingInline: space.x1,
      minInlineSize: "3.25rem",
      textAlign: "center",
      color: "var(--arc-tone)",
      backgroundColor: "color-mix(in oklab, var(--arc-tone) 12%, transparent)",
    }),
  },
});

type Slots = ReturnType<typeof traceViewStyles>;

const TONES: Readonly<Record<Tone, string>> = {
  success: tones.success,
  warning: tones.warning,
  danger: tones.danger,
  info: tones.info,
  neutral: tones.neutral,
};

const VALUE_LENGTH = 80;

function valueText(value: InspectedValue): string {
  const text = value.kind === "string" ? value.value : inspectedJson(value);
  return text.length > VALUE_LENGTH ? `${text.slice(0, VALUE_LENGTH)}…` : text;
}

export interface TraceViewProps extends Customisable<Slots> {
  steps: readonly TraceStep[];
  "aria-label"?: string;
  /** How each kind looks; a kind left out is its own name, neutral. */
  kinds?: Readonly<Record<string, TraceKind>>;
  /** A step chosen, by Enter or a press: go to its `location`. */
  onSelect?: (step: TraceStep) => void;
  /** Levels open at first. @default every level */
  openLevels?: number;
}

/**
 * A run's trace as nested steps: calls holding what they called, witnesses,
 * assertions, events, gas, each with its kind, what happened, what it
 * returned and a duration or a cost at its end. A failed step carries a
 * cross. Choosing a step hands it to `onSelect`, which opens its source.
 *
 * ```tsx
 * <TraceView
 *   steps={trace}
 *   kinds={{ call: { tone: "info" }, revert: { tone: "danger" } }}
 *   onSelect={(step) => step.location && reveal(step.location)}
 * />
 * ```
 *
 * One Tab stop; the arrows walk and fold the steps, as a tree's do.
 */
export function TraceView(props: TraceViewProps) {
  const messages = useArcMessages(WORDS);
  function cls(): Slots {
    return parts(traceViewStyles(), props.classes);
  }
  const index = createMemo(() => {
    const byId = new Map<string, TraceStep>();
    function walk(steps: readonly TraceStep[]): void {
      for (const step of steps) {
        byId.set(step.id, step);
        walk(step.children ?? []);
      }
    }
    walk(props.steps);
    return byId;
  });
  function nodeOf(step: TraceStep): TreeNode {
    const look = props.kinds?.[step.kind];
    return {
      id: step.id,
      label: step.text,
      icon: (
        <span
          class={arc(
            cls().kind,
            TONES[step.failed === true ? "danger" : (look?.tone ?? "neutral")],
          )}
        >
          {look?.label ?? step.kind}
        </span>
      ),
      description: step.value === undefined ? undefined : valueText(step.value),
      end:
        step.failed === true ? (
          <>
            {step.detail}
            <StatusIcon kind="failure" label={messages().runFailed} />
          </>
        ) : (
          step.detail
        ),
      children: step.children?.map(nodeOf),
    };
  }
  const nodes = createMemo(() => props.steps.map(nodeOf));
  function open(steps: readonly TraceStep[], levels: number): string[] {
    if (levels <= 0) return [];
    return steps.flatMap((step) =>
      (step.children?.length ?? 0) > 0 ? [step.id, ...open(step.children ?? [], levels - 1)] : [],
    );
  }
  return (
    <TreeView
      class={arc(cls().root, props.class, props.className)}
      aria-label={props["aria-label"] ?? messages().trace}
      items={nodes()}
      selectionMode="single"
      defaultExpandedKeys={open(props.steps, props.openLevels ?? Number.POSITIVE_INFINITY)}
      onAction={(key: Key) => {
        const step = index().get(String(key));
        if (step !== undefined) props.onSelect?.(step);
      }}
      empty={
        <EmptyState
          placement="section"
          classes={centeredEmptyState}
          heading={messages().traceEmpty}
        />
      }
    />
  );
}

import { type Child, For, Show } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Button } from "@barqjs/ui/button";

import {
  type Customisable,
  type DescriptionItem,
  DescriptionList,
  parts,
  useArcMessages,
} from "@barqjs/arc";
import {
  arcLayer as arc,
  fg,
  gap,
  glyph,
  layout,
  space,
  tone as tones,
  truncate,
  type,
} from "@barqjs/arc/style";
import * as english from "@barqjs/arc/english";

import {
  CodeText,
  type ResultAction,
  type ResultCode,
  type ResultStatusLook,
  STATUS_GLYPHS,
  type ResultStatus,
} from "./result-tree.tsx";
import { type TraceStep, TraceView } from "./trace-view.tsx";

const WORDS = {
  findingFlow: english.findingFlow,
  findingFix: english.findingFix,
};

export const findingDetailStyles = variants({
  slots: {
    root: arc(layout.column, gap[3], layout.minZero),
    heading: arc(layout.row, gap[2], layout.minZero, type.label),
    glyph: arc(layout.inlineCentre, layout.noShrink, glyph.sm, fg.toneBase),
    title: arc(truncate, layout.minZero),
    code: arc(type.meta, layout.noShrink),
    link: arc(fg.muted, { textDecorationLine: "underline", textUnderlineOffset: "2px" }),
    message: arc(type.body),
    section: arc(layout.column, gap[1], layout.minZero),
    label: arc(fg.muted, {
      fontSize: "0.6875rem",
      fontWeight: 600,
      letterSpacing: "0.05em",
      textTransform: "uppercase",
      lineHeight: 1.2,
    }),
    fix: arc(type.body, fg.muted),
    facts: arc({
      "& [data-slot=description-list]": {
        gridTemplateColumns: "7.5rem minmax(0, 1fr)",
      },
    }),
    actions: arc(layout.row, layout.wrap, gap[1], { marginInlineStart: `calc(${space.x2} * -1)` }),
  },
});

type Slots = ReturnType<typeof findingDetailStyles>;

export interface FindingDetailProps extends Customisable<Slots> {
  /** Its status, for its glyph: a severity. */
  status?: ResultStatus;
  /** How the status is drawn, when it is one arc does not know. */
  look?: ResultStatusLook;
  /** What sort of finding it is: "Direct witness disclosure". */
  title: string;
  /** The rule's code, a link to its documentation when it has an `href`. */
  code?: ResultCode;
  /** What it found. Text in backticks is drawn as code. */
  message: string;
  /** Where the value went, source to sink, each step going to its place. */
  flow?: readonly TraceStep[];
  onFlowSelect?: (step: TraceStep) => void;
  /** How to put it right. Text in backticks is drawn as code. */
  fix?: string;
  /** Facts about it, in a 120px label column: a rule's severity, a circuit's size. */
  facts?: readonly DescriptionItem[];
  /** Quiet buttons in one row: Go to sink, Allow, Copy as SARIF. */
  actions?: readonly ResultAction[];
  /** Under the rest: what the app adds. */
  children?: Child;
  id?: string;
}

/**
 * One finding of an analysis, for the detail beside a `ResultTree`: its
 * rule with its code, what it found, the flow from source to sink as a
 * `TraceView`, how to fix it, its facts and its actions.
 *
 * ```tsx
 * <FindingDetail
 *   status="error"
 *   title="Direct witness disclosure"
 *   code={{ value: "MP001", href: rulesUrl("MP001") }}
 *   message="Witness `localCount` reaches the exported return"
 *   flow={[
 *     { id: "source", kind: "source", text: "witness `localCount`", location: declared },
 *     { id: "sink", kind: "sink", text: "exported return", location: returned },
 *   ]}
 *   onFlowSelect={(step) => step.location && reveal(step.location)}
 *   fix="Hash the witness with `persistentCommit` before it leaves the circuit."
 *   actions={[{ id: "go", label: "Go to sink", onAction: goToSink }]}
 * />
 * ```
 */
export function FindingDetail(props: FindingDetailProps) {
  const messages = useArcMessages(WORDS);
  function cls(): Slots {
    return parts(findingDetailStyles(), props.classes);
  }
  function look(): ResultStatusLook | undefined {
    if (props.look !== undefined) return props.look;
    const known = (STATUS_GLYPHS as Readonly<Record<string, Omit<ResultStatusLook, "label">>>)[
      props.status ?? ""
    ];
    return known === undefined ? undefined : { label: "", ...known };
  }
  return (
    <article
      class={arc(cls().root, props.class, props.className)}
      id={props.id}
      data-slot="finding-detail"
      data-status={props.status}
    >
      <h3 class={arc(cls().heading, layout.flush)} data-slot="finding-detail-heading">
        <Show when={look()}>
          {(shown: () => ResultStatusLook) => {
            const Glyph = shown().icon;
            return (
              <span class={arc(cls().glyph, tones[shown().tone])} aria-hidden="true">
                {Glyph === undefined ? null : <Glyph />}
              </span>
            );
          }}
        </Show>
        <span class={cls().title} data-slot="finding-detail-title">
          {props.title}
        </span>
        <Show when={props.code !== undefined}>
          <span class={cls().code} data-slot="finding-detail-code" dir="ltr">
            <Show when={props.code?.href !== undefined} fallback={props.code?.value}>
              <a class={cls().link} href={props.code?.href} target="_blank" rel="noreferrer">
                {props.code?.value}
              </a>
            </Show>
          </span>
        </Show>
      </h3>
      <p class={cls().message} data-slot="finding-detail-message" dir="auto">
        <CodeText text={props.message} />
      </p>
      <Show when={(props.flow?.length ?? 0) > 0}>
        <section class={cls().section} data-slot="finding-detail-flow">
          <span class={cls().label}>{messages().findingFlow}</span>
          <TraceView
            aria-label={messages().findingFlow}
            steps={props.flow ?? []}
            onSelect={props.onFlowSelect}
          />
        </section>
      </Show>
      <Show when={props.fix !== undefined}>
        <section class={cls().section} data-slot="finding-detail-fix">
          <span class={cls().label}>{messages().findingFix}</span>
          <p class={arc(cls().fix, layout.flush)} dir="auto">
            <CodeText text={props.fix ?? ""} />
          </p>
        </section>
      </Show>
      <Show when={(props.facts?.length ?? 0) > 0}>
        <div class={cls().facts} data-slot="finding-detail-facts">
          <DescriptionList density="compact" divided={false} items={props.facts ?? []} />
        </div>
      </Show>
      <Show when={(props.actions?.length ?? 0) > 0}>
        <div class={cls().actions} data-slot="finding-detail-actions">
          <For each={props.actions ?? []}>
            {(action: ResultAction) => (
              <Button
                size="sm"
                variant="ghost"
                isDisabled={action.isDisabled}
                onPress={() => action.onAction()}
              >
                {action.label}
              </Button>
            )}
          </For>
        </div>
      </Show>
      {props.children}
    </article>
  );
}

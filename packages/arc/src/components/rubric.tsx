import { For, Show } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Check } from "@barqjs/lucide/icons/check";

import { arcLayer as arc } from "../layer.ts";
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
  place,
  plainList,
  surface,
  type,
} from "../style/index.ts";

export interface RubricLevel {
  id: string;
  title: string;
  points: number | null;
  description?: string;
}

export interface RubricCriterion {
  id: string;
  title: string;
  levels: readonly RubricLevel[];
}

export const rubricStyles = variants({
  slots: {
    root: arc(layout.column, gap[4], layout.minZero),
    summaryBar: arc(
      surface.card,
      layout.row,
      layout.between,
      layout.wrap,
      gap[3],
      place.paddedSection,
    ),
    summaryLabel: arc(type.label),
    summaryScore: arc(type.subheading, type.strong, type.numeric),
    criterion: arc(surface.card, layout.column, { overflow: "hidden" }),
    criterionHeader: arc(
      surface.sunken,
      edge.bottom,
      layout.row,
      layout.between,
      gap[2],
      place.paddedBar,
    ),
    criterionTitle: arc(type.label),
    criterionMax: arc(type.meta, type.numeric),
    levels: arc(plainList, layout.gridDivided, {
      gridTemplateColumns: "repeat(auto-fit, minmax(min(11rem, 100%), 1fr))",
    }),
    cell: arc(bg.card, layout.column, gap[1], place.paddedSection, {
      alignContent: "start",
    }),
    cellButton: arc(
      bg.card,
      edge.none,
      focus.inset,
      interaction.pressable,
      layout.column,
      gap[1],
      layout.fill,
      layout.startAlign,
      place.paddedSection,
      {
        alignContent: "start",
      },
    ),
    cellAwarded: arc(bg.primarySubtle, edge.primaryAward),
    levelHead: arc(layout.row, layout.between, layout.wrap, gap[2]),
    levelTitle: arc(type.label),
    levelPoints: arc(type.meta, type.numeric),
    awardedBadge: arc(layout.row, gap[1], type.xs, type.medium, fg.primary, glyph.sm),
    levelDesc: arc(type.meta, type.written),
  },
});

export type RubricSlots = ReturnType<typeof rubricStyles>;

export interface RubricProps extends Customisable<RubricSlots> {
  criteria: readonly RubricCriterion[];
  /** Map of `criterionId -> levelId` for awarded/selected levels. */
  selected?: Readonly<Record<string, string | undefined>>;
  /** When provided, clicking a level selects it for grading. */
  onSelect?: (criterionId: string, levelId: string) => void;
  /** Show numeric point totals per level and summary bar. @default true */
  showPoints?: boolean;
  /** Accessible label for the rubric. @default "Rubric" */
  label?: string;
  id?: string;
}

function bestPoints(criterion: RubricCriterion): number {
  let max = 0;
  for (const level of criterion.levels) {
    if (level.points !== null && level.points > max) max = level.points;
  }
  return max;
}

/**
 * Responsive evaluation rubric displaying criteria and achievement levels in an
 * auto-fitting grid. Supports both read-only review (with awarded highlights)
 * and interactive grading with live total score calculation.
 */
export function Rubric(props: RubricProps) {
  function cls(): RubricSlots {
    return parts(rubricStyles(), props.classes);
  }

  function showPoints(): boolean {
    return props.showPoints !== false;
  }

  function totalPossible(): number {
    let sum = 0;
    for (const c of props.criteria) sum += bestPoints(c);
    return sum;
  }

  function totalAwarded(): number {
    let sum = 0;
    for (const c of props.criteria) {
      const pickedId = props.selected?.[c.id];
      if (pickedId === undefined) continue;
      const lvl = c.levels.find((l) => l.id === pickedId);
      if (lvl !== undefined && lvl.points !== null) sum += lvl.points;
    }
    return sum;
  }

  function hasSelection(): boolean {
    return (
      props.selected !== undefined && Object.values(props.selected).some((v) => v !== undefined)
    );
  }

  return (
    <section
      id={props.id}
      aria-label={props.label ?? "Rubric"}
      class={arc(cls().root, props.class, props.className)}
      data-slot="rubric"
    >
      <Show when={showPoints() && (hasSelection() || props.onSelect !== undefined)}>
        <div class={cls().summaryBar} data-slot="rubric-summary">
          <span class={cls().summaryLabel}>Total score</span>
          <span class={cls().summaryScore}>
            {`${String(totalAwarded())} / ${String(totalPossible())} pts`}
          </span>
        </div>
      </Show>

      <For each={props.criteria}>
        {(criterion) => (
          <div class={cls().criterion} data-slot="rubric-criterion">
            <div class={cls().criterionHeader}>
              <h3 class={cls().criterionTitle}>{criterion.title}</h3>
              <Show when={showPoints()}>
                <span class={cls().criterionMax}>{`${String(bestPoints(criterion))} pts`}</span>
              </Show>
            </div>

            <ul class={cls().levels}>
              <For each={criterion.levels}>
                {(level) => {
                  function awarded(): boolean {
                    return props.selected?.[criterion.id] === level.id;
                  }
                  function renderInner() {
                    return (
                      <>
                        <span class={cls().levelHead}>
                          <span class={cls().levelTitle}>{level.title}</span>
                          <Show when={showPoints()}>
                            <span class={cls().levelPoints}>
                              {level.points === null ? "—" : `${String(level.points)} pts`}
                            </span>
                          </Show>
                        </span>
                        <Show when={awarded()}>
                          <span class={cls().awardedBadge}>
                            <Check aria-hidden="true" />
                            <span>Awarded</span>
                          </span>
                        </Show>
                        <Show when={level.description !== undefined}>
                          <span class={cls().levelDesc}>{level.description}</span>
                        </Show>
                      </>
                    );
                  }

                  return (
                    <li
                      class={
                        props.onSelect !== undefined
                          ? bg.card
                          : arc(cls().cell, awarded() ? cls().cellAwarded : undefined)
                      }
                      data-slot="rubric-level"
                      data-awarded={awarded() ? "" : undefined}
                    >
                      <Show when={props.onSelect !== undefined} fallback={renderInner()}>
                        <button
                          type="button"
                          class={arc(cls().cellButton, awarded() ? cls().cellAwarded : undefined)}
                          aria-pressed={awarded()}
                          onClick={() => props.onSelect?.(criterion.id, level.id)}
                        >
                          {renderInner()}
                        </button>
                      </Show>
                    </li>
                  );
                }}
              </For>
            </ul>
          </div>
        )}
      </For>
    </section>
  );
}

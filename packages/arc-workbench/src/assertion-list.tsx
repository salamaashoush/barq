import { For, Show } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { srOnly } from "@barqjs/ui/sr-only";
import { tokens } from "@barqjs/ui/theme/tokens";

import { type Customisable, EmptyState, StatusIcon, parts } from "@barqjs/arc";
import {
  arcLayer as arc,
  edge,
  fg,
  gap,
  layout,
  place,
  surface,
  tone,
  truncate,
  type,
} from "@barqjs/arc/style";

export interface AssertionEntry {
  id: string;
  /** What was checked (e.g. "Status code", "Response time", "JSON body"). */
  source: string;
  /** Optional path or header key (e.g. `$.data.status`, `content-type`). */
  property?: string;
  /** Comparison wording (e.g. "equals", "less than", "contains"). */
  comparison: string;
  expected: string;
  actual: string | null;
  passed: boolean;
  /** Optional delta explanation when failed (e.g. "120 ms over"). */
  delta?: string;
}

export const assertionListStyles = variants({
  slots: {
    root: arc(surface.card, layout.scrollInline),
    table: arc(layout.fill, type.sm, { borderCollapse: "collapse" }),
    head: arc(surface.sunken, edge.bottom, fg.muted),
    th: arc(type.xs, type.medium, place.padded, { textAlign: "start", whiteSpace: "nowrap" }),
    row: arc({ "& + &": { borderBlockStart: `1px solid ${tokens.border}` } }),
    cell: arc(place.padded),
    statusCell: arc(place.padded, { width: "2.25rem" }),
    assertionText: arc(layout.row, layout.wrap, gap[1.5]),
    property: arc(type.mono, type.xs),
    comparison: arc(fg.muted),
    mono: arc(type.mono, type.xs, truncate),
    actualWrap: arc(layout.column, gap[0.5], layout.minZero),
    actualFailed: arc(tone.danger, fg.tone, type.medium),
    delta: arc(type.xs, tone.danger, fg.tone),
  },
});

export type AssertionListSlots = ReturnType<typeof assertionListStyles>;

export interface AssertionListProps extends Customisable<AssertionListSlots> {
  assertions: readonly AssertionEntry[];
  caption?: string;
  emptyTitle?: string;
  id?: string;
}

/**
 * Expected-vs-actual assertion result table for HTTP monitors, browser checks,
 * and contract verifications, showing pass/fail icons, property selectors, and
 * miss deltas.
 */
export function AssertionList(props: AssertionListProps) {
  function cls(): AssertionListSlots {
    return parts(assertionListStyles(), props.classes);
  }

  return (
    <Show
      when={props.assertions.length > 0}
      fallback={<EmptyState placement="section" heading={props.emptyTitle ?? "No assertions"} />}
    >
      <div
        id={props.id}
        class={arc(cls().root, props.class, props.className)}
        data-slot="assertion-list"
      >
        <table class={cls().table} aria-label={props.caption ?? "Assertions"}>
          <thead class={cls().head}>
            <tr>
              <th scope="col" class={cls().th}>
                <span class={srOnly}>Result</span>
              </th>
              <th scope="col" class={cls().th}>
                Assertion
              </th>
              <th scope="col" class={cls().th}>
                Expected
              </th>
              <th scope="col" class={cls().th}>
                Actual
              </th>
            </tr>
          </thead>
          <tbody>
            <For each={props.assertions}>
              {(item) => (
                <tr
                  class={cls().row}
                  data-slot="assertion-row"
                  data-passed={item.passed ? "" : undefined}
                >
                  <td class={cls().statusCell}>
                    <StatusIcon
                      kind={item.passed ? "success" : "failure"}
                      label={item.passed ? "Passed" : "Failed"}
                    />
                  </td>
                  <td class={cls().cell}>
                    <span class={cls().assertionText}>
                      <span>{item.source}</span>
                      <Show when={item.property !== undefined}>
                        <code class={cls().property}>{item.property}</code>
                      </Show>
                      <span class={cls().comparison}>{item.comparison}</span>
                    </span>
                  </td>
                  <td class={cls().cell}>
                    <code class={cls().mono}>{item.expected}</code>
                  </td>
                  <td class={cls().cell}>
                    <div class={cls().actualWrap}>
                      <code class={arc(cls().mono, !item.passed ? cls().actualFailed : undefined)}>
                        {item.actual ?? "none"}
                      </code>
                      <Show when={!item.passed && item.delta !== undefined}>
                        <span class={cls().delta}>{item.delta}</span>
                      </Show>
                    </div>
                  </td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>
    </Show>
  );
}

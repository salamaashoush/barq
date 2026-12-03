import { type Child, For, Show, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Check } from "@barqjs/lucide/icons/check";
import { Minus } from "@barqjs/lucide/icons/minus";
import { Badge } from "@barqjs/ui/badge";
import { tokens } from "@barqjs/ui/theme/tokens";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import {
  edge,
  fg,
  gap,
  glyph,
  layout,
  place,
  plainList,
  space,
  surface,
  tone,
  type,
} from "../style/index.ts";
import { SegmentedControl } from "./segmented-control.tsx";

export type BillingInterval = "monthly" | "annual";

export interface PricingPlan {
  id: string;
  name: string;
  description?: string;
  /** Price string for monthly billing (e.g. "$29", "Free", "Custom"). */
  monthlyPrice: string;
  /** Optional price string for annual billing (e.g. "$24"). */
  annualPrice?: string;
  /** Suffix after the price (e.g. "/ month"). */
  unit?: string;
  /** Optional badge shown beside the plan name (e.g. "Popular", "Current plan"). */
  badge?: string;
  highlighted?: boolean;
  features: readonly Child[];
  cta?: Child;
}

export interface ComparisonFeature {
  id: string;
  label: string;
  /** Value per plan ID: boolean renders a check/dash, string/Child renders text. */
  values: Readonly<Record<string, Child>>;
}

export interface ComparisonGroup {
  id: string;
  title: string;
  features: readonly ComparisonFeature[];
}

export const pricingPlansStyles = variants({
  slots: {
    root: arc(layout.column, gap[6], layout.minZero),
    toggleRow: arc(layout.row, layout.centre, gap[3]),
    grid: arc(plainList, gap[4], {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(min(15.5rem, 100%), 1fr))",
      alignItems: "stretch",
    }),
    card: arc(surface.card, layout.column, gap[5], { padding: space.x5 }),
    cardHighlighted: arc(edge.primaryRing),
    cardHead: arc(layout.column, gap[1.5]),
    nameRow: arc(layout.row, layout.between, gap[2]),
    name: arc(type.subheading, type.strong),
    desc: arc(type.meta),
    priceRow: arc(layout.row, gap[1], { alignItems: "baseline" }),
    price: arc(type.stat),
    unit: arc(type.meta),
    featureList: arc(plainList, layout.column, gap[2], layout.grow),
    featureItem: arc(layout.row, gap[2], type.sm, { alignItems: "flex-start" }),
    checkIcon: arc(tone.success, fg.tone, glyph.sm, layout.noShrink, {
      marginBlockStart: space.x0_5,
    }),
    tableCheckIcon: arc(tone.success, fg.tone, glyph.sm, layout.inlineCentre),
    dashIcon: arc(fg.faint, glyph.sm, layout.inlineCentre),
    ctaWrap: arc({ marginBlockStart: "auto" }),
    tableWrap: arc(surface.card, layout.scrollInline),
    table: arc(layout.fill, type.sm, { borderCollapse: "collapse" }),
    tableHead: arc(surface.sunken, edge.bottom),
    th: arc(type.label, place.padded, type.tableHead),
    thPlan: arc(type.label, place.padded, { textAlign: "center", whiteSpace: "nowrap" }),
    groupRow: arc(surface.sunken, edge.top, edge.bottom),
    groupCell: arc(type.overline, fg.muted, place.paddedStrip, layout.startAlign),
    row: arc({ "& + &": { borderBlockStart: `1px solid ${tokens.border}` } }),
    featureCell: arc(place.padded, type.normal, layout.startAlign),
    valueCell: arc(place.padded, type.numeric, { textAlign: "center" }),
  },
});

export type PricingPlansSlots = ReturnType<typeof pricingPlansStyles>;

export interface PricingPlansProps extends Customisable<PricingPlansSlots> {
  plans: readonly PricingPlan[];
  interval?: BillingInterval;
  defaultInterval?: BillingInterval;
  onIntervalChange?: (interval: BillingInterval) => void;
  /** Optional savings badge shown beside the annual toggle (e.g. "Save 20%"). */
  annualBadge?: string;
  id?: string;
}

/**
 * Responsive pricing plan cards with an optional monthly/annual billing toggle,
 * highlighted recommended tier, feature checklists, and CTA slots.
 */
export function PricingPlans(props: PricingPlansProps) {
  const [localInterval, setLocalInterval] = createSignal<BillingInterval>(
    props.defaultInterval ?? "monthly",
    { ownedWrite: true },
  );

  function cls(): PricingPlansSlots {
    return parts(pricingPlansStyles(), props.classes);
  }

  function interval(): BillingInterval {
    return props.interval ?? localInterval();
  }

  function hasAnnual(): boolean {
    return props.plans.some((p) => p.annualPrice !== undefined);
  }

  function updateInterval(next: string): void {
    const val: BillingInterval = next === "annual" ? "annual" : "monthly";
    setLocalInterval(val);
    props.onIntervalChange?.(val);
  }

  return (
    <div
      id={props.id}
      class={arc(cls().root, props.class, props.className)}
      data-slot="pricing-plans"
    >
      <Show when={hasAnnual()}>
        <div class={cls().toggleRow}>
          <SegmentedControl
            aria-label="Billing interval"
            value={interval()}
            onChange={updateInterval}
            items={[
              { value: "monthly", label: "Monthly" },
              { value: "annual", label: "Annual" },
            ]}
          />
          <Show when={props.annualBadge !== undefined}>
            <Badge variant="secondary">{props.annualBadge}</Badge>
          </Show>
        </div>
      </Show>

      <ul class={cls().grid} aria-label="Plans">
        <For each={props.plans}>
          {(plan) => {
            function priceText(): string {
              return interval() === "annual" && plan.annualPrice !== undefined
                ? plan.annualPrice
                : plan.monthlyPrice;
            }
            return (
              <li
                class={arc(
                  cls().card,
                  plan.highlighted === true ? cls().cardHighlighted : undefined,
                )}
                data-slot="pricing-plan"
                data-highlighted={plan.highlighted === true ? "" : undefined}
              >
                <div class={cls().cardHead}>
                  <div class={cls().nameRow}>
                    <h3 class={cls().name}>{plan.name}</h3>
                    <Show when={plan.badge !== undefined}>
                      <Badge variant={plan.highlighted === true ? "default" : "secondary"}>
                        {plan.badge}
                      </Badge>
                    </Show>
                  </div>
                  <Show when={plan.description !== undefined}>
                    <p class={cls().desc}>{plan.description}</p>
                  </Show>
                </div>

                <div class={cls().priceRow}>
                  <span class={cls().price}>{priceText()}</span>
                  <Show when={plan.unit !== undefined}>
                    <span class={cls().unit}>{plan.unit}</span>
                  </Show>
                </div>

                <ul class={cls().featureList}>
                  <For each={plan.features}>
                    {(feat) => (
                      <li class={cls().featureItem}>
                        <span class={cls().checkIcon} aria-hidden="true">
                          <Check />
                        </span>
                        <span>{feat}</span>
                      </li>
                    )}
                  </For>
                </ul>

                <Show when={plan.cta !== undefined}>
                  <div class={cls().ctaWrap}>{plan.cta}</div>
                </Show>
              </li>
            );
          }}
        </For>
      </ul>
    </div>
  );
}

// --- PlanComparison -----------------------------------------------------------

export interface PlanComparisonColumn {
  id: string;
  label: string;
}

export interface PlanComparisonProps extends Customisable<PricingPlansSlots> {
  plans: readonly PlanComparisonColumn[];
  groups: readonly ComparisonGroup[];
  caption?: string;
  id?: string;
}

/** Grouped feature comparison matrix across plans (booleans render as check/dash). */
export function PlanComparison(props: PlanComparisonProps) {
  function cls(): PricingPlansSlots {
    return parts(pricingPlansStyles(), props.classes);
  }

  return (
    <div
      id={props.id}
      class={arc(cls().tableWrap, props.class, props.className)}
      data-slot="plan-comparison"
    >
      <table class={cls().table} aria-label={props.caption ?? "Plan comparison"}>
        <thead class={cls().tableHead}>
          <tr>
            <th scope="col" class={cls().th}>
              Feature
            </th>
            <For each={props.plans}>
              {(plan) => (
                <th scope="col" class={cls().thPlan}>
                  {plan.label}
                </th>
              )}
            </For>
          </tr>
        </thead>
        <tbody>
          <For each={props.groups}>
            {(group) => (
              <>
                <tr class={cls().groupRow}>
                  <th scope="colgroup" colSpan={props.plans.length + 1} class={cls().groupCell}>
                    {group.title}
                  </th>
                </tr>
                <For each={group.features}>
                  {(feature) => (
                    <tr class={cls().row}>
                      <th scope="row" class={cls().featureCell}>
                        {feature.label}
                      </th>
                      <For each={props.plans}>
                        {(plan) => {
                          const val = feature.values[plan.id];
                          return (
                            <td class={cls().valueCell}>
                              <Show when={typeof val === "boolean"} fallback={val ?? "—"}>
                                <Show
                                  when={val === true}
                                  fallback={
                                    <span class={cls().dashIcon} aria-label="Not included">
                                      <Minus />
                                    </span>
                                  }
                                >
                                  <span class={cls().tableCheckIcon} aria-label="Included">
                                    <Check />
                                  </span>
                                </Show>
                              </Show>
                            </td>
                          );
                        }}
                      </For>
                    </tr>
                  )}
                </For>
              </>
            )}
          </For>
        </tbody>
      </table>
    </div>
  );
}

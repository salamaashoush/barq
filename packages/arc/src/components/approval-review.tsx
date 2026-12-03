import { type Child, For, Show, createUniqueId } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ShieldCheck } from "@barqjs/lucide/icons/shield-check";
import { Badge } from "@barqjs/ui/badge";
import { Button } from "@barqjs/ui/button";
import { NativeSelect, NativeSelectOption } from "@barqjs/ui/native-select";
import { tokens } from "@barqjs/ui/theme/tokens";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import {
  bg,
  edge,
  fg,
  gap,
  glyph,
  layout,
  place,
  plainList,
  rounded,
  space,
  square,
  surface,
  tone,
  type,
} from "../style/index.ts";
import type { Tone } from "../theme/tokens.ts";
import { InlineAlert } from "./alert.tsx";
import { type DescriptionItem, DescriptionList } from "./description-list.tsx";

export interface ApprovalRequester {
  name: string;
  origin?: string;
  badge?: string;
  icon?: Child;
}

export interface ApprovalCandidate {
  id: string;
  label: string;
}

export interface ApprovalItem {
  id: string;
  label: Child;
  detail?: Child;
  mono?: boolean;
}

export interface ApprovalGroup {
  id: string;
  title: string;
  subtitle?: string;
  /** Optional selectable source/credential/account answering this group. */
  candidates?: readonly ApprovalCandidate[];
  selectedCandidateId?: string;
  onSelectCandidate?: (candidateId: string) => void;
  items: readonly ApprovalItem[];
  warning?: string;
}

export interface ApprovalNotice {
  tone: Tone;
  title: string;
  body: Child;
}

export const approvalReviewStyles = variants({
  slots: {
    root: arc(surface.card, layout.column, { overflow: "hidden" }),
    header: arc(layout.row, gap[3], edge.bottom, place.paddedBar, { paddingBlock: space.x4 }),
    avatar: arc(
      layout.centre,
      layout.noShrink,
      rounded.lg,
      square.x8,
      tone.info,
      bg.tone,
      fg.tone,
      glyph.md,
    ),
    requesterMeta: arc(layout.column, gap[0.5], layout.grow, layout.minZero),
    requesterRow: arc(layout.row, layout.wrap, gap[2]),
    requesterName: arc(type.subheading, type.strong),
    origin: arc(type.meta, type.mono),
    body: arc(layout.column, gap[4], { padding: space.x4 }),
    group: arc(surface.bordered, layout.column, { overflow: "hidden" }),
    groupHeader: arc(
      surface.sunken,
      edge.bottom,
      layout.row,
      layout.between,
      layout.wrap,
      gap[2],
      place.paddedBar,
    ),
    groupTitleWrap: arc(layout.column, gap[0.5], layout.minZero),
    groupTitle: arc(type.label),
    groupSubtitle: arc(type.meta),
    candidateSelect: arc({ width: "auto", minWidth: "10rem" }),
    itemList: arc(plainList, layout.column),
    item: arc(layout.row, layout.between, layout.wrap, gap[2], place.paddedBar, {
      paddingBlock: space.x2,
      "& + &": { borderBlockStart: `1px solid ${tokens.border}` },
    }),
    itemLabel: arc(type.sm),
    itemMono: arc(type.mono, type.xs),
    itemDetail: arc(type.meta),
    groupWarn: arc(place.paddedBar, edge.top, { paddingBlock: space.x3 }),
    footer: arc(
      surface.sunken,
      edge.top,
      layout.row,
      layout.end,
      layout.wrap,
      gap[2],
      place.paddedBar,
      { paddingBlock: space.x3 },
    ),
  },
});

export type ApprovalReviewSlots = ReturnType<typeof approvalReviewStyles>;

export interface ApprovalReviewProps extends Customisable<ApprovalReviewSlots> {
  requester: ApprovalRequester;
  /** Optional headline summarizing the request (e.g. "Approve transaction" or "Share credentials"). */
  summary?: Child;
  /** Optional key-value metadata facts (network, fee, redirect URI, etc.). */
  facts?: readonly DescriptionItem[];
  /** Optional top-level risk or cross-credential linkage warning. */
  notice?: ApprovalNotice;
  /** Grouped claims, capabilities, or OAuth scopes requested. */
  groups?: readonly ApprovalGroup[];
  /** Extra custom body content (e.g. a `ValueInspector` for message payload). */
  children?: Child;
  onApprove: () => void;
  onDeny: () => void;
  pending?: boolean;
  approveDisabled?: boolean;
  approveLabel?: string;
  denyLabel?: string;
  id?: string;
}

/**
 * Structured consent, OAuth authorization, verifiable-credential disclosure, or
 * wallet-signing review panel. Presents the requester identity, transaction or
 * request facts, grouped capabilities/claims with optional source pickers, risk
 * warnings, and Approve / Deny actions.
 */
export function ApprovalReview(props: ApprovalReviewProps) {
  const headingId = createUniqueId();

  function cls(): ApprovalReviewSlots {
    return parts(approvalReviewStyles(), props.classes);
  }

  return (
    <section
      id={props.id}
      aria-labelledby={headingId}
      class={arc(cls().root, props.class, props.className)}
      data-slot="approval-review"
    >
      <header class={cls().header} data-slot="approval-review-header">
        <span class={cls().avatar} aria-hidden="true">
          {props.requester.icon ?? <ShieldCheck />}
        </span>
        <div class={cls().requesterMeta}>
          <div class={cls().requesterRow}>
            <h2 id={headingId} class={cls().requesterName}>
              {props.requester.name}
            </h2>
            <Show when={props.requester.badge !== undefined}>
              <Badge variant="secondary">{props.requester.badge}</Badge>
            </Show>
          </div>
          <Show when={props.requester.origin !== undefined}>
            <span class={cls().origin} dir="ltr">
              {props.requester.origin}
            </span>
          </Show>
          <Show when={props.summary !== undefined}>
            <p class={type.body}>{props.summary}</p>
          </Show>
        </div>
      </header>

      <div class={cls().body} data-slot="approval-review-body">
        <Show when={props.notice !== undefined}>
          <InlineAlert tone={props.notice?.tone ?? "warning"} title={props.notice?.title ?? ""}>
            {props.notice?.body}
          </InlineAlert>
        </Show>

        <Show when={(props.facts?.length ?? 0) > 0}>
          <DescriptionList
            aria-label="Request details"
            density="compact"
            items={props.facts ?? []}
          />
        </Show>

        <For each={props.groups ?? []}>
          {(group) => (
            <div class={cls().group} data-slot="approval-review-group">
              <div class={cls().groupHeader}>
                <div class={cls().groupTitleWrap}>
                  <span class={cls().groupTitle}>{group.title}</span>
                  <Show when={group.subtitle !== undefined}>
                    <span class={cls().groupSubtitle}>{group.subtitle}</span>
                  </Show>
                </div>
                <Show
                  when={
                    (group.candidates?.length ?? 0) > 1 && group.onSelectCandidate !== undefined
                  }
                >
                  <NativeSelect
                    class={cls().candidateSelect}
                    aria-label={`Select source for ${group.title}`}
                    value={group.selectedCandidateId ?? group.candidates?.[0]?.id ?? ""}
                    onChange={(event: Event) => {
                      const val = (event.currentTarget as HTMLSelectElement).value;
                      group.onSelectCandidate?.(val);
                    }}
                  >
                    <For each={group.candidates ?? []}>
                      {(candidate) => (
                        <NativeSelectOption value={candidate.id}>
                          {candidate.label}
                        </NativeSelectOption>
                      )}
                    </For>
                  </NativeSelect>
                </Show>
              </div>

              <Show when={group.items.length > 0}>
                <ul class={cls().itemList}>
                  <For each={group.items}>
                    {(item) => (
                      <li class={cls().item}>
                        <span class={item.mono === true ? cls().itemMono : cls().itemLabel}>
                          {item.label}
                        </span>
                        <Show when={item.detail !== undefined}>
                          <span class={cls().itemDetail}>{item.detail}</span>
                        </Show>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>

              <Show when={group.warning !== undefined}>
                <div class={cls().groupWarn}>
                  <InlineAlert tone="warning" title={group.warning ?? ""} />
                </div>
              </Show>
            </div>
          )}
        </For>

        <Show when={props.children !== undefined}>{props.children}</Show>
      </div>

      <footer class={cls().footer} data-slot="approval-review-footer">
        <Button
          type="button"
          variant="outline"
          disabled={props.pending === true}
          onPress={() => props.onDeny()}
        >
          {props.denyLabel ?? "Deny"}
        </Button>
        <Button
          type="button"
          disabled={props.pending === true || props.approveDisabled === true}
          onPress={() => props.onApprove()}
        >
          {props.approveLabel ?? "Approve"}
        </Button>
      </footer>
    </section>
  );
}

import { type Child, For, Show, createUniqueId, onCleanup, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ShieldCheck } from "@barqjs/lucide/icons/shield-check";
import { Badge } from "@barqjs/ui/badge";
import { Button } from "@barqjs/ui/button";
import { Checkbox } from "@barqjs/ui/checkbox";
import { Dialog, DialogContent, DialogTitle } from "@barqjs/ui/dialog";
import { NativeSelect, NativeSelectOption } from "@barqjs/ui/native-select";
import { srOnly } from "@barqjs/ui/sr-only";
import { tokens } from "@barqjs/ui/theme/tokens";

import { arcLayer as arc } from "../layer.ts";
import { Given } from "../lib/given.tsx";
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
import { useArcMessages } from "./messages.ts";
import { type ModalOwnProps, defineModal, openModal } from "./modals.tsx";
import * as english from "./english.ts";

const WORDS = { approvalRefused: english.approvalRefused };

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
  /** At the start: an account's avatar. */
  media?: Child;
  /** Given, the item is a choice with a box to tick: an account to share, a claim to disclose. */
  selected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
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
  /** What this part of the request is, above its items: a transaction's sender and fee. */
  facts?: readonly DescriptionItem[];
  /** Under the items: the code a transaction runs, the data it carries. */
  content?: Child;
  /**
   * Given, the group is a choice with a box to tick in its header: one
   * transaction of a batch to sign or leave out.
   */
  selected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
  /** Why this part is refused whatever the answer; the group shows it and offers no choice. */
  refusal?: Child;
}

export interface ApprovalNotice {
  tone: Tone;
  title: string;
  body: Child;
  /** Beside the notice: what fixes it, such as funding the account that pays. */
  actions?: Child;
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
    groupTitleWrap: arc(layout.column, gap[0.5], layout.minZero, layout.grow),
    groupChoice: arc(layout.row, gap[2], layout.minZero, layout.grow),
    groupFacts: arc(place.paddedBar, edge.bottom, { paddingBlock: space.x3 }),
    groupContent: arc(layout.column, gap[2], edge.top, place.paddedBar, { paddingBlock: space.x3 }),
    refused: arc({ opacity: "0.72" }),
    groupTitle: arc(type.label),
    groupSubtitle: arc(type.meta),
    candidateSelect: arc({ width: "auto", minWidth: "10rem" }),
    itemList: arc(plainList, layout.column),
    item: arc(layout.row, layout.between, layout.wrap, gap[2], place.paddedBar, {
      paddingBlock: space.x2,
      "& + &": { borderBlockStart: `1px solid ${tokens.border}` },
    }),
    itemLead: arc(layout.row, gap[2], layout.minZero),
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
    options: arc(layout.row, gap[2], layout.grow, layout.minZero, type.sm),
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
  /** At the start of the foot, beside the decision: approve the rest of the session without asking. */
  options?: Child;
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
  const messages = useArcMessages(WORDS);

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
          <InlineAlert
            tone={props.notice?.tone ?? "warning"}
            title={props.notice?.title ?? ""}
            actions={props.notice?.actions}
          >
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
          {(group) => {
            const titleId = createUniqueId();
            function choosable(): boolean {
              return group.onSelectedChange !== undefined && group.refusal === undefined;
            }
            return (
              <div
                class={arc(cls().group, group.refusal !== undefined ? cls().refused : undefined)}
                data-slot="approval-review-group"
                data-refused={group.refusal !== undefined ? "" : undefined}
              >
                <div class={cls().groupHeader}>
                  <div class={cls().groupChoice}>
                    <Show when={choosable()}>
                      <Checkbox
                        aria-labelledby={titleId}
                        isSelected={group.selected === true}
                        onChange={(on: boolean) => group.onSelectedChange?.(on)}
                      />
                    </Show>
                    <div class={cls().groupTitleWrap}>
                      <span id={titleId} class={cls().groupTitle}>
                        {group.title}
                      </span>
                      <Show when={group.subtitle !== undefined}>
                        <span class={cls().groupSubtitle}>{group.subtitle}</span>
                      </Show>
                    </div>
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

                <Show when={group.refusal !== undefined}>
                  <div class={cls().groupWarn}>
                    <InlineAlert tone="danger" title={messages().approvalRefused}>
                      {group.refusal}
                    </InlineAlert>
                  </div>
                </Show>

                <Show when={(group.facts?.length ?? 0) > 0}>
                  <div class={cls().groupFacts}>
                    <DescriptionList
                      aria-label={group.title}
                      density="compact"
                      items={group.facts ?? []}
                    />
                  </div>
                </Show>

                <Show when={group.items.length > 0}>
                  <ul class={cls().itemList}>
                    <For each={group.items}>
                      {(item) => {
                        const labelId = createUniqueId();
                        return (
                          <li class={cls().item}>
                            <span class={cls().itemLead}>
                              <Show when={item.onSelectedChange !== undefined}>
                                <Checkbox
                                  aria-labelledby={labelId}
                                  isSelected={item.selected === true}
                                  onChange={(on: boolean) => item.onSelectedChange?.(on)}
                                />
                              </Show>
                              <Show when={item.media !== undefined}>{item.media}</Show>
                              <span
                                id={labelId}
                                class={item.mono === true ? cls().itemMono : cls().itemLabel}
                              >
                                {item.label}
                              </span>
                            </span>
                            <Show when={item.detail !== undefined}>
                              <span class={cls().itemDetail}>{item.detail}</span>
                            </Show>
                          </li>
                        );
                      }}
                    </For>
                  </ul>
                </Show>

                <Show when={group.warning !== undefined}>
                  <div class={cls().groupWarn}>
                    <InlineAlert tone="warning" title={group.warning ?? ""} />
                  </div>
                </Show>

                <Show when={group.content !== undefined}>
                  <div class={cls().groupContent}>{group.content}</div>
                </Show>
              </div>
            );
          }}
        </For>

        <Show when={props.children !== undefined}>{props.children}</Show>
      </div>

      <footer class={cls().footer} data-slot="approval-review-footer">
        <Given part={props.options}>
          {(options) => <div class={cls().options}>{options()}</div>}
        </Given>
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

export interface ApprovalRequest extends Omit<
  ApprovalReviewProps,
  "onApprove" | "onDeny" | "pending" | "id" | "classes"
> {
  /** Names the dialog for a screen reader: "Sign a transaction". */
  title: string;
}

export const approvalDialogStyles = variants({
  slots: {
    content: arc({
      padding: "0",
      gap: "0",
      overflow: "hidden",
      "@media (width >= 40rem)": { maxWidth: "36rem" },
    }),
    review: arc({
      border: "none",
      borderRadius: "0",
      boxShadow: "none",
      background: "transparent",
    }),
    body: arc({ maxBlockSize: "min(62vh, 40rem)", overflowY: "auto" }),
  },
});

interface Asked extends ApprovalRequest {
  readonly sequence: number;
}

interface Answering {
  sequence: number;
  deny: () => void;
}

let asked = 0;
let answering: Answering | undefined;

function ApprovalDialog(props: Asked & ModalOwnProps<boolean>) {
  const cls = approvalDialogStyles();
  const sequence = untrack(() => props.sequence);
  if (sequence !== asked) props.modal.resolve(false);
  else answering = { sequence, deny: () => props.modal.resolve(false) };
  onCleanup(() => {
    if (answering?.sequence === sequence) answering = undefined;
  });
  return (
    <Dialog isOpen={props.modal.isOpen()} onOpenChange={props.modal.onOpenChange}>
      <DialogContent class={cls.content} showCloseButton={false} data-slot="approval-dialog">
        <DialogTitle class={srOnly}>{props.title}</DialogTitle>
        <ApprovalReview
          {...props}
          classes={{ root: cls.review, body: cls.body }}
          onApprove={() => props.modal.resolve(true)}
          onDeny={() => props.modal.resolve(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function loadApprovalDialog() {
  return Promise.resolve(ApprovalDialog);
}

/**
 * Asks for an approval in a dialog drawing `ApprovalReview`, and waits:
 * `true` once approved, `false` once denied or dismissed. As with
 * `confirm()`, a second request while one is open answers the first `false`,
 * so nothing is approved unseen and two dialogs never stack.
 *
 * ```ts
 * const signed = await requestApproval({
 *   title: "Sign a transaction",
 *   requester: { name: "Acme", origin: "https://acme.example.com" },
 *   facts: [{ id: "fee", term: "Most it can cost", details: "0.0001 KDA" }],
 *   approveLabel: "Sign",
 * });
 * ```
 *
 * The request's getters stay live, so its items and groups may be choices;
 * read what was ticked once it resolves. Drawn in the modal host
 * `<ArcProvider>` mounts.
 */
export async function requestApproval(request: ApprovalRequest): Promise<boolean> {
  asked += 1;
  answering?.deny();
  const modal = defineModal<Asked & ModalOwnProps<boolean>>(
    `arc-approval-${String(asked)}`,
    loadApprovalDialog,
  );
  // The request's own descriptors, so its getters keep reading.
  const props = Object.defineProperties(
    { sequence: asked },
    Object.getOwnPropertyDescriptors(request),
  ) as Asked;
  return (await openModal(modal, props)) === true;
}

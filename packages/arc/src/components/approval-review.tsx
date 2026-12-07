import { type Child, For, Show, children, createUniqueId, onCleanup, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ChevronRight } from "@barqjs/lucide/icons/chevron-right";
import { Globe } from "@barqjs/lucide/icons/globe";
import { Button } from "@barqjs/ui/button";
import { Checkbox } from "@barqjs/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@barqjs/ui/collapsible";
import { Dialog, DialogContent, DialogTitle } from "@barqjs/ui/dialog";
import { NativeSelect, NativeSelectOption } from "@barqjs/ui/native-select";
import { srOnly } from "@barqjs/ui/sr-only";

import { arcLayer as arc } from "../layer.ts";
import { Given } from "../lib/given.tsx";
import { type Customisable, parts } from "../lib/parts.ts";
import {
  bg,
  control,
  edge,
  fg,
  gap,
  glyph,
  grouped,
  layout,
  place,
  plainList,
  space,
  square,
  surface,
  truncate,
  type,
} from "../style/index.ts";
import type { Tone } from "../theme/tokens.ts";
import { InlineAlert } from "./alert.tsx";
import type { DescriptionItem } from "./description-list.tsx";
import { useArcMessages } from "./messages.ts";
import { type ModalOwnProps, defineModal, openModal } from "./modals.tsx";
import * as english from "./english.ts";

const WORDS = {
  approvalRefused: english.approvalRefused,
  approvalDetails: english.approvalDetails,
};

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
  /**
   * Under the items, folded away behind a word to open it: the code a
   * transaction runs, the data it carries.
   */
  content?: Child;
  /** The word that opens `content`. @default "Details" */
  contentLabel?: string;
  /** `content` starts open. @default false */
  contentOpen?: boolean;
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
    // Who is asking, then what for: the name and where it comes from are
    // read before the question, as a payment sheet names the shop first.
    header: arc(layout.column, gap[4], place.insetWide, {
      paddingBlockStart: space.x5,
      paddingBlockEnd: space.x1,
    }),
    requester: arc(layout.row, gap[3], layout.minZero),
    avatar: arc(
      layout.centre,
      layout.noShrink,
      bg.muted,
      fg.muted,
      glyph.md,
      square.x10,
      edge.inner,
      {
        borderRadius: "28%",
        overflow: "hidden",
        "& > :is(img, [data-slot])": { inlineSize: "100%", blockSize: "100%", objectFit: "cover" },
      },
    ),
    requesterMeta: arc(layout.column, layout.grow, layout.minZero, { gap: "1px" }),
    requesterRow: arc(layout.row, gap[2], layout.minZero),
    requesterName: arc(type.label, truncate),
    // Which wallet is asked, as words after the name: a fact, not a state.
    requesterBadge: arc(type.meta, layout.noShrink),
    origin: arc(type.meta, truncate),
    ask: arc(layout.column, gap[1]),
    title: arc(type.heading),
    summary: arc(type.body, fg.muted),
    // What the answer moves, at the size it matters: an amount, a recipient.
    hero: arc(layout.columnCentre, layout.centreAlign, gap[1], {
      paddingBlock: space.x3,
    }),
    body: arc(layout.column, gap[4], place.insetWide, { paddingBlock: space.x4 }),
    facts: grouped.card,
    fact: grouped.row,
    factTerm: grouped.term,
    factValue: grouped.value,
    group: arc(layout.column, gap[2]),
    groupHeader: arc(layout.row, layout.between, layout.wrap, gap[2]),
    groupTitleWrap: arc(layout.row, layout.wrap, gap[2], layout.minZero, layout.grow, {
      alignItems: "baseline",
    }),
    groupChoice: arc(layout.row, gap[2], layout.minZero, layout.grow),
    groupChoiceLabel: arc(layout.row, gap[2], layout.minZero, layout.grow, { cursor: "pointer" }),
    refused: arc({ opacity: "0.72" }),
    groupTitle: arc(type.label),
    groupSubtitle: arc(type.meta),
    candidateSelect: arc({ width: "auto", minWidth: "10rem" }),
    itemList: arc(plainList, grouped.card),
    item: arc(grouped.row),
    itemSelectable: arc(grouped.row, { cursor: "pointer" }),
    itemLead: arc(layout.row, gap[2], layout.minZero, layout.grow),
    itemLabel: arc(type.sm, layout.minZero),
    itemMono: arc(type.mono, type.xs, layout.minZero, { overflowWrap: "anywhere" }),
    itemDetail: arc(type.meta, layout.noShrink),
    // What a request carries underneath: closed until someone wants to read it.
    more: arc(layout.column, gap[2]),
    moreTrigger: arc(control.bare, layout.inlineRow, gap[1], type.meta, type.medium, glyph.sm, {
      alignSelf: "flex-start",
      cursor: "pointer",
      "&[aria-expanded=true] > svg": { rotate: "90deg" },
    }),
    moreContent: arc(layout.column, gap[2]),
    footer: arc(layout.column, gap[3], place.insetWide, {
      paddingBlockStart: space.x1,
      paddingBlockEnd: "max(calc(var(--spacing) * 5), env(safe-area-inset-bottom))",
    }),
    options: arc(layout.row, gap[2], layout.minZero, type.sm),
    // Two answers of one width, the one that goes ahead at the end.
    actions: arc(layout.gridRow, gap[2], { gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)" }),
  },
});

export type ApprovalReviewSlots = ReturnType<typeof approvalReviewStyles>;

export interface ApprovalReviewProps extends Customisable<ApprovalReviewSlots> {
  requester: ApprovalRequester;
  /** What is asked, as the heading: "Sign transaction", "Connect to Acme". */
  title?: Child;
  /** A sentence under the heading: what approving means. */
  summary?: Child;
  /** What the answer moves, drawn large under the heading: an amount and where it goes. */
  hero?: Child;
  /** Key-value facts in one card: network, fee, redirect URI. */
  facts?: readonly DescriptionItem[];
  /** Optional top-level risk or cross-credential linkage warning. */
  notice?: ApprovalNotice;
  /** Grouped claims, capabilities, or OAuth scopes requested. */
  groups?: readonly ApprovalGroup[];
  /** Extra custom body content (e.g. a `ValueInspector` for message payload). */
  children?: Child;
  /** Over the decision: approve the rest of the session without asking. */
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
 * A request to approve, laid out as a payment sheet is: who asks and from
 * where, what for, what the answer moves, the facts in one card, then what
 * is granted in groups, each a card of short rows with what it carries
 * underneath folded away. Two answers of one width at the foot. For a
 * wallet's signature, an OAuth consent, a credential to disclose.
 */
export function ApprovalReview(props: ApprovalReviewProps) {
  const headingId = createUniqueId();
  const messages = useArcMessages(WORDS);
  const title = children(() => props.title);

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
        <div class={cls().requester}>
          <span class={cls().avatar} aria-hidden="true">
            {props.requester.icon ?? <Globe />}
          </span>
          <div class={cls().requesterMeta}>
            <div class={cls().requesterRow}>
              <span id={title.isEmpty() ? headingId : undefined} class={cls().requesterName}>
                {props.requester.name}
              </span>
              <Show when={props.requester.badge !== undefined}>
                <span class={cls().requesterBadge}>{props.requester.badge}</span>
              </Show>
            </div>
            <Show when={props.requester.origin !== undefined}>
              <span class={cls().origin} dir="ltr">
                {props.requester.origin}
              </span>
            </Show>
          </div>
        </div>
        <Show when={!title.isEmpty() || props.summary !== undefined}>
          <div class={cls().ask}>
            <Show when={!title.isEmpty()}>
              <h2 id={headingId} class={cls().title}>
                {title()}
              </h2>
            </Show>
            <Given part={props.summary}>
              {(summary) => <p class={cls().summary}>{summary()}</p>}
            </Given>
          </div>
        </Show>
      </header>

      <div class={cls().body} data-slot="approval-review-body">
        <Given part={props.hero}>
          {(hero) => (
            <div class={cls().hero} data-slot="approval-review-hero">
              {hero()}
            </div>
          )}
        </Given>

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
          <dl class={arc(cls().facts, layout.flush)} data-slot="approval-review-facts">
            <For each={props.facts ?? []}>
              {(fact) => (
                <div class={cls().fact}>
                  <dt class={cls().factTerm}>{fact.term}</dt>
                  <dd class={arc(cls().factValue, layout.flush)}>
                    {fact.details}
                    {fact.action}
                  </dd>
                </div>
              )}
            </For>
          </dl>
        </Show>

        <For each={props.groups ?? []}>
          {(group) => {
            const titleId = createUniqueId();
            const refusal = children(() => group.refusal);
            function choosable(): boolean {
              return group.onSelectedChange !== undefined && refusal.isEmpty();
            }
            return (
              <div
                class={cls().group}
                data-slot="approval-review-group"
                data-refused={refusal.isEmpty() ? undefined : ""}
              >
                <div class={arc(cls().groupHeader, refusal.isEmpty() ? undefined : cls().refused)}>
                  <Show
                    when={choosable()}
                    fallback={
                      <div class={cls().groupChoice}>
                        <div class={cls().groupTitleWrap}>
                          <span id={titleId} class={cls().groupTitle}>
                            {group.title}
                          </span>
                          <Show when={group.subtitle !== undefined}>
                            <span class={cls().groupSubtitle}>{group.subtitle}</span>
                          </Show>
                        </div>
                      </div>
                    }
                  >
                    <label class={cls().groupChoiceLabel}>
                      <Checkbox
                        aria-labelledby={titleId}
                        isSelected={group.selected === true}
                        onChange={(on: boolean) => group.onSelectedChange?.(on)}
                      />
                      <div class={cls().groupTitleWrap}>
                        <span id={titleId} class={cls().groupTitle}>
                          {group.title}
                        </span>
                        <Show when={group.subtitle !== undefined}>
                          <span class={cls().groupSubtitle}>{group.subtitle}</span>
                        </Show>
                      </div>
                    </label>
                  </Show>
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

                <Show when={!refusal.isEmpty()}>
                  <InlineAlert tone="danger" title={messages().approvalRefused}>
                    {refusal()}
                  </InlineAlert>
                </Show>

                <Show when={(group.facts?.length ?? 0) > 0}>
                  <dl
                    class={arc(
                      cls().facts,
                      layout.flush,
                      refusal.isEmpty() ? undefined : cls().refused,
                    )}
                    aria-label={group.title}
                  >
                    <For each={group.facts ?? []}>
                      {(fact) => (
                        <div class={cls().fact}>
                          <dt class={cls().factTerm}>{fact.term}</dt>
                          <dd class={arc(cls().factValue, layout.flush)}>
                            {fact.details}
                            {fact.action}
                          </dd>
                        </div>
                      )}
                    </For>
                  </dl>
                </Show>

                <Show when={group.items.length > 0}>
                  <ul class={arc(cls().itemList, refusal.isEmpty() ? undefined : cls().refused)}>
                    <For each={group.items}>
                      {(item) => {
                        const labelId = createUniqueId();
                        return (
                          <Show
                            when={item.onSelectedChange !== undefined}
                            fallback={
                              <li class={cls().item}>
                                <span class={cls().itemLead}>
                                  {item.media}
                                  <span
                                    id={labelId}
                                    class={item.mono === true ? cls().itemMono : cls().itemLabel}
                                  >
                                    {item.label}
                                  </span>
                                </span>
                                <Given part={item.detail}>
                                  {(detail) => <span class={cls().itemDetail}>{detail()}</span>}
                                </Given>
                              </li>
                            }
                          >
                            <li>
                              <label class={cls().itemSelectable}>
                                <span class={cls().itemLead}>
                                  <Checkbox
                                    aria-labelledby={labelId}
                                    isSelected={item.selected === true}
                                    onChange={(on: boolean) => item.onSelectedChange?.(on)}
                                  />
                                  {item.media}
                                  <span
                                    id={labelId}
                                    class={item.mono === true ? cls().itemMono : cls().itemLabel}
                                  >
                                    {item.label}
                                  </span>
                                </span>
                                <Given part={item.detail}>
                                  {(detail) => <span class={cls().itemDetail}>{detail()}</span>}
                                </Given>
                              </label>
                            </li>
                          </Show>
                        );
                      }}
                    </For>
                  </ul>
                </Show>

                <Show when={group.warning !== undefined}>
                  <InlineAlert tone="warning" title={group.warning ?? ""} />
                </Show>

                <Given part={group.content}>
                  {(content) => (
                    <Collapsible class={cls().more} defaultOpen={group.contentOpen === true}>
                      <CollapsibleTrigger class={cls().moreTrigger}>
                        <ChevronRight aria-hidden="true" />
                        {group.contentLabel ?? messages().approvalDetails}
                      </CollapsibleTrigger>
                      <CollapsibleContent class={cls().moreContent}>{content()}</CollapsibleContent>
                    </Collapsible>
                  )}
                </Given>
              </div>
            );
          }}
        </For>

        {props.children}
      </div>

      <footer class={cls().footer} data-slot="approval-review-footer">
        <Given part={props.options}>
          {(options) => <div class={cls().options}>{options()}</div>}
        </Given>
        <div class={cls().actions}>
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={props.pending === true}
            onPress={() => props.onDeny()}
          >
            {props.denyLabel ?? "Deny"}
          </Button>
          <Button
            type="button"
            size="lg"
            disabled={props.pending === true || props.approveDisabled === true}
            onPress={() => props.onApprove()}
          >
            {props.approveLabel ?? "Approve"}
          </Button>
        </div>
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
      "@media (width >= 40rem)": { maxWidth: "26rem" },
    }),
    review: arc({
      border: "none",
      borderRadius: "0",
      boxShadow: "none",
      background: "transparent",
      maxBlockSize: "calc(100dvh - 2rem)",
    }),
    body: arc(layout.grow, { minBlockSize: "0px", overflowY: "auto" }),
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

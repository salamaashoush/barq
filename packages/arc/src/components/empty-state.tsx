import { type Child, Match, Show, Switch, children } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { useLocale } from "@barqjs/aria/i18n";
import { CircleCheck } from "@barqjs/lucide/icons/circle-check";
import { LockKeyhole } from "@barqjs/lucide/icons/lock-keyhole";
import { SearchX } from "@barqjs/lucide/icons/search-x";
import { Button } from "@barqjs/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@barqjs/ui/empty";
import type { UiProps } from "@barqjs/ui/props";

import { arcLayer as arc } from "../layer.ts";
import { Given } from "../lib/given.tsx";
import { type Customisable, parts } from "../lib/parts.ts";
import { bg, edge, fg, gap, glyph, layout, place, space, tone, type } from "../style/index.ts";
import { arc as arcTokens } from "../theme/tokens.ts";
import { useArcMessages } from "./messages.ts";
import * as english from "./english.ts";

const WORDS = {
  allDone: english.allDone,
  restrictedHeading: english.restrictedHeading,
  noMatchesHeading: english.noMatchesHeading,
  nothingHere: english.nothingHere,
  noMatchesDescription: english.noMatchesDescription,
  askAnAdmin: english.askAnAdmin,
  askForAccess: english.askForAccess,
  clearFilters: english.clearFilters,
};

export type EmptyStateVariant = "plain" | "outline";

/**
 * Why it is empty: nothing there yet, nothing left to do, nothing the
 * reader may see, or nothing that matches the filters. All but the first
 * bring their own icon and words, so they read alike on every page.
 */
export type EmptyStateKind = "empty" | "done" | "restricted" | "filtered";

/**
 * Where it stands: `page` stands in for a page's or a tab's whole content;
 * `section` is a quiet line inside a card or a panel whose own heading
 * already says what is missing.
 */
export type EmptyStatePlacement = "page" | "section";

export const emptyStateVariants = variants({
  slots: {
    root: arc({}),
    header: arc({}),
    media: arc({}),
    title: arc({}),
    description: arc({}),
    body: arc(layout.column, gap[2], type.sm),
    actions: arc(layout.wrap, layout.centre, gap[2], { flexDirection: "row" }),
  },
  variants: {
    variant: {
      plain: { root: edge.none },
      outline: { root: arc(edge.frame, { borderColor: arcTokens.borderStrong }) },
    },
    kind: {
      empty: {},
      done: { media: arc(tone.success, bg.tone, fg.toneBase) },
      restricted: { media: arc(fg.muted) },
      filtered: { media: arc(fg.muted) },
    },
    placement: {
      page: {},
      section: {
        // From the top of what holds it, its own height: ui's empty grows and
        // centres itself, which in a section put two lines of words in the
        // middle of an otherwise empty panel.
        root: arc(layout.startAlign, place.unpadded, gap[3], {
          flex: "0 0 auto",
          alignItems: "flex-start",
          justifyContent: "flex-start",
          textWrap: "pretty",
        }),
        header: arc(layout.startAlign, {
          display: "grid",
          gridTemplateColumns: "auto minmax(0, 1fr)",
          justifyItems: "start",
          maxWidth: "42rem",
          rowGap: space.x0_5,
          columnGap: "0px",
        }),
        media: arc(glyph.md, {
          gridRow: "span 2",
          alignSelf: "start",
          width: "auto",
          height: "auto",
          marginBlockStart: space.x0_5,
          marginBlockEnd: "0px",
          marginInlineEnd: space.x2,
          backgroundColor: "transparent",
        }),
        title: arc(type.sm, type.normal, fg.muted, { gridColumnStart: "2" }),
        description: arc(type.xs, { gridColumnStart: "2" }),
        body: arc({ alignItems: "flex-start" }),
        actions: arc({ justifyContent: "flex-start" }),
      },
    },
    hasIcon: {
      true: {},
      false: {},
    },
  },
  compound: [
    {
      when: { placement: "section", hasIcon: true },
      use: {
        body: arc({ paddingInlineStart: space.x6 }),
        actions: arc({ paddingInlineStart: space.x6 }),
      },
    },
  ],
  defaults: { variant: "plain", kind: "empty", placement: "page", hasIcon: false },
});

type Slots = ReturnType<typeof emptyStateVariants>;

export interface EmptyStateProps extends Omit<UiProps, "class" | "className">, Customisable<Slots> {
  /** What would be here, drawn in a muted square: `<Inbox />`. A kind brings its own. */
  icon?: Child;
  /** Not `title`, which is the attribute every element takes. @default the kind's own words */
  heading?: Child;
  /** @default the kind's own words, for the kinds that have them */
  description?: Child;
  /** What fills it: one button, or a few. */
  actions?: Child;
  /** Between the words and the actions: a list of tips, a detail. */
  children?: Child;
  /** `outline` draws the dashed frame, for an empty area on a plain page. @default "plain" */
  variant?: EmptyStateVariant;
  /** @default "empty" */
  kind?: EmptyStateKind;
  /** @default "page" */
  placement?: EmptyStatePlacement;
  /** With `kind="filtered"`: a Clear filters button that runs this. */
  onClearFilters?: () => void;
  /** With `kind="restricted"`: who can grant access, named in the description. */
  grantedBy?: readonly string[];
  /** Makes the heading a heading of this level, for a state that is the page's own. */
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6;
}

/**
 * A list or an area with nothing in it yet, and what to do about that.
 *
 * ```tsx
 * <EmptyState
 *   icon={<Inbox />}
 *   heading="No invoices yet"
 *   description="They appear here once one is sent."
 *   actions={<Button onPress={create}>New invoice</Button>}
 * />
 * <EmptyState kind="filtered" onClearFilters={clear} />
 * <EmptyState kind="restricted" grantedBy={["Ola", "Sam"]} placement="section" />
 * ```
 *
 * A kind other than `empty` says why in its own icon and words, which
 * `heading` and `description` replace. In a `section` it is a quiet line
 * at the start, and only a kind that is not "nothing yet" is marked with
 * its icon.
 */
export function EmptyState(props: EmptyStateProps) {
  const messages = useArcMessages(WORDS);
  const locale = useLocale();
  const icon = children(() => props.icon);
  const ownHeading = children(() => props.heading);
  const ownDescription = children(() => props.description);
  const actions = children(() => props.actions);
  function kind(): EmptyStateKind {
    return props.kind ?? "empty";
  }
  function placement(): EmptyStatePlacement {
    return props.placement ?? "page";
  }
  function cls(): Slots {
    return parts(
      emptyStateVariants({
        variant: props.variant,
        kind: kind(),
        placement: placement(),
        hasIcon: hasIcon(),
      }),
      props.classes,
    );
  }
  // A section's heading already names what is missing, so only a kind is marked there.
  function ownIcon(): boolean {
    return placement() === "page" && !icon.isEmpty();
  }
  function hasIcon(): boolean {
    return ownIcon() || kind() !== "empty";
  }
  function heading(): Child {
    if (!ownHeading.isEmpty()) return ownHeading();
    if (kind() === "done") return messages().allDone;
    if (kind() === "restricted") return messages().restrictedHeading;
    if (kind() === "filtered") return messages().noMatchesHeading;
    return messages().nothingHere;
  }
  function described(): boolean {
    if (!ownDescription.isEmpty()) return true;
    return (kind() === "filtered" && placement() === "page") || kind() === "restricted";
  }
  function description(): Child | undefined {
    if (!ownDescription.isEmpty()) return ownDescription();
    if (kind() === "filtered" && placement() === "page") return messages().noMatchesDescription;
    if (kind() !== "restricted") return undefined;
    const names = props.grantedBy ?? [];
    if (names.length === 0) return messages().askAnAdmin;
    const list = new Intl.ListFormat(locale().locale, { type: "disjunction" }).format(names);
    return messages().askForAccess(list);
  }
  function clearable(): boolean {
    return kind() === "filtered" && props.onClearFilters !== undefined;
  }
  return (
    <Empty
      {...props}
      data-slot={props["data-slot"] ?? "empty-state"}
      data-variant={props.variant ?? "plain"}
      data-kind={kind()}
      data-placement={placement()}
      class={arc(cls().root, props.class, props.className)}
    >
      <EmptyHeader class={cls().header}>
        <Show when={hasIcon()}>
          <EmptyMedia variant="icon" class={cls().media} aria-hidden="true">
            <Switch>
              <Match when={ownIcon()}>{icon()}</Match>
              <Match when={kind() === "done"}>
                <CircleCheck />
              </Match>
              <Match when={kind() === "restricted"}>
                <LockKeyhole />
              </Match>
              <Match when={kind() === "filtered"}>
                <SearchX />
              </Match>
            </Switch>
          </EmptyMedia>
        </Show>
        <EmptyTitle class={cls().title}>
          <Show when={props.headingLevel !== undefined} fallback={heading()}>
            <span role="heading" aria-level={props.headingLevel} data-slot="empty-state-heading">
              {heading()}
            </span>
          </Show>
        </EmptyTitle>
        <Show when={described()}>
          <EmptyDescription class={cls().description}>{description()}</EmptyDescription>
        </Show>
      </EmptyHeader>
      <Given part={props.children}>
        {(body) => (
          <div class={cls().body} data-slot="empty-state-body">
            {body()}
          </div>
        )}
      </Given>
      <Show when={!actions.isEmpty() || clearable()}>
        <EmptyContent class={cls().actions}>
          <Show when={clearable()}>
            <Button
              variant="outline"
              size={placement() === "section" ? "sm" : "default"}
              onPress={() => props.onClearFilters?.()}
            >
              {messages().clearFilters}
            </Button>
          </Show>
          {actions()}
        </EmptyContent>
      </Show>
    </Empty>
  );
}

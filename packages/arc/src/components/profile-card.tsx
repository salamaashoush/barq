import { type Child, For, Show, createSignal, onCleanup, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { dateFormatter } from "@barqjs/aria/i18n";
import { Clock } from "@barqjs/lucide/icons/clock";
import { UserX } from "@barqjs/lucide/icons/user-x";
import { interval } from "@barqjs/primitives/timer";
import { Skeleton } from "@barqjs/ui/skeleton";
import type { RenderPart } from "@barqjs/ui/slot";

import { arcLayer as arc } from "../layer.ts";
import { Given } from "../lib/given.tsx";
import { type Customisable, parts, rendered } from "../lib/parts.ts";
import {
  edge,
  fg,
  gap,
  layout,
  place,
  plainList,
  rounded,
  space,
  square,
  surface,
  type,
} from "../style/index.ts";
import { arc as arcTokens } from "../theme/tokens.ts";
import type { Person } from "./avatar-stack.tsx";
import { type Moment, hydrated, toDate } from "./format.tsx";
import { useArcMessages } from "./messages.ts";
import { PersonAvatar } from "./person-avatar.tsx";
import { type CustomStatus, type Presence, PresenceDot, PresenceStatus } from "./presence.tsx";
import * as english from "./english.ts";

const WORDS = {
  personMissing: english.personMissing,
  contactDetails: english.contactDetails,
  localTime: english.localTime,
  timeIn: english.timeIn,
  about: english.about,
};

/** One way to reach someone, or one fact about them. */
export interface ProfileContact {
  key: string;
  /** What it is: `"Email"`, `"Phone"`. */
  label: string;
  value: Child;
  /** Opens it: `mailto:`, `tel:`, a profile page. */
  href?: string;
  /** Beside the label: a mail or a phone icon. */
  icon?: Child;
}

export const profileCardStyles = variants({
  slots: {
    root: arc(layout.column, layout.minZero, gap[4]),
    header: arc(layout.row, layout.minZero, gap[3]),
    avatar: arc(layout.noShrink, square.x12, {
      '& [data-slot="avatar-fallback"]': {
        fontSize: "var(--text-base)",
        lineHeight: "1",
      },
      '& [data-slot="presence-dot"]': {
        inlineSize: space.x2_5,
        blockSize: space.x2_5,
      },
    }),
    identity: arc(layout.column, layout.grow, layout.minZero, gap[0.5]),
    name: arc(type.heading, layout.flush, { overflowWrap: "anywhere" }),
    title: arc(type.sm, fg.muted, layout.flush),
    presence: arc(surface.sunken, edge.all, rounded.md, type.xs, place.paddedPill, {
      alignSelf: "flex-start",
      maxInlineSize: "100%",
    }),
    actions: arc(layout.row, layout.wrap, gap[2]),
    contacts: arc(plainList, layout.column, gap[3]),
    contact: arc(layout.row, gap[3]),
    contactIcon: arc(
      surface.sunken,
      edge.all,
      rounded.md,
      layout.centre,
      layout.noShrink,
      square.x8,
      fg.muted,
      {
        "& > svg": { inlineSize: space.x4, blockSize: space.x4 },
      },
    ),
    contactBody: arc(layout.column, layout.minZero, gap[0.5]),
    contactLabel: arc(type.xs, fg.muted),
    contactValue: arc(type.sm, type.medium, {
      overflowWrap: "anywhere",
      "& > a": {
        color: arcTokens.link,
        textDecorationLine: "none",
        ":hover": { textDecorationLine: "underline", textUnderlineOffset: "3px" },
      },
    }),
    section: arc(layout.column, gap[2], edge.top, { paddingBlockStart: space.x4 }),
    sectionHeading: arc(type.xs, type.medium, fg.muted, layout.flush),
    about: arc(type.sm, fg.muted, { lineHeight: "1.6" }),
    missing: arc(layout.column, layout.centre, layout.centreAlign, layout.grow, gap[3], {
      paddingBlock: space.x8,
    }),
    missingIcon: arc(surface.sunken, edge.all, rounded.full, layout.centre, square.x10, fg.muted, {
      "& > svg": { inlineSize: space.x5, blockSize: space.x5 },
    }),
    missingText: arc(type.sm, fg.muted, layout.flush),
    skeletonAvatar: arc(rounded.full, layout.noShrink, square.x12),
    skeletonName: arc({ blockSize: space.x4, inlineSize: "55%" }),
    skeletonLine: arc({ blockSize: space.x3_5, inlineSize: "38%" }),
    skeletonAction: arc(rounded.md, { blockSize: space.x8, inlineSize: "5.25rem" }),
    skeletonIcon: arc(rounded.md, layout.noShrink, square.x8),
    skeletonMeta: arc({ blockSize: space.x3, inlineSize: "3.5rem" }),
    skeletonValue: arc({ blockSize: space.x3_5, inlineSize: "10rem" }),
  },
  variants: {
    variant: {
      card: { root: arc(surface.card, { padding: space.x5 }) },
      panel: {
        root: arc({ padding: space.x5 }),
        header: arc(layout.columnCentre, layout.centreAlign, gap[3]),
        identity: arc(layout.columnCentre),
        avatar: arc({
          inlineSize: "4.5rem",
          blockSize: "4.5rem",
          '& [data-slot="avatar-fallback"]': {
            fontSize: "var(--text-xl)",
            lineHeight: "1",
          },
          '& [data-slot="presence-dot"]': {
            insetInlineEnd: space.x0_5,
            insetBlockEnd: space.x0_5,
            inlineSize: space.x3,
            blockSize: space.x3,
          },
        }),
        presence: arc({ alignSelf: "center" }),
        actions: arc(layout.centre),
      },
    },
  },
  defaults: { variant: "card" },
});

export type ProfileCardSlots = ReturnType<typeof profileCardStyles>;

export interface ProfileCardRenders {
  name?: RenderPart<Child>;
}

export interface ProfileCardProps extends Customisable<ProfileCardSlots> {
  person: Person;
  /** Their presence, a dot on the avatar and a word under the name. */
  presence?: Presence;
  /** What they say about themselves, shown until it lapses. */
  status?: CustomStatus;
  /** Their role or title, under the name. */
  title?: Child;
  /** Message, call: their own buttons. */
  actions?: Child;
  contacts?: readonly ProfileContact[];
  /** Where they are, so their own time is written beside the reader's: `"Europe/Berlin"`. */
  timeZone?: string;
  /** What they wrote about themselves. */
  about?: Child;
  /** The moment the local time is written for on the server and while hydrating. */
  now?: Moment;
  /** A card, or the column of a side panel with the avatar centred and larger. @default "card" */
  variant?: "card" | "panel";
  /** Shapes in place of the person while they load. */
  loading?: boolean;
  /** Nobody to show: the person was not found, or was removed. */
  missing?: boolean;
  /** Another element for the name: a heading at the page's level. */
  renders?: ProfileCardRenders;
  id?: string;
}

/**
 * A person at a glance: who they are, whether they are around, what they
 * said about themselves, how to reach them and what time it is where they
 * are. A member's card, a side panel opened from a name.
 *
 * ```tsx
 * <ProfileCard
 *   person={{ name: "Salama Ashoush", src: avatar }}
 *   presence="online"
 *   status={{ emoji: "🌴", text: "On leave", expiresAt: "2026-12-01" }}
 *   title="Engineering"
 *   timeZone="Africa/Cairo"
 *   contacts={[{ key: "email", label: "Email", value: "salama@example.com", href: "mailto:salama@example.com" }]}
 *   actions={<Button>Message</Button>}
 * />
 * ```
 *
 * A region named by the person's name. The presence is a dot with its word,
 * the status a `PresenceStatus`; the local time is written once the page
 * has hydrated (or for `now`), so the server and the browser agree.
 */
export function ProfileCard(props: ProfileCardProps) {
  const messages = useArcMessages(WORDS);
  const clock = dateFormatter({ timeStyle: "short", timeZone: untrack(() => props.timeZone) });
  const local = hydrated();
  const [tick, setTick] = createSignal(0, { ownedWrite: true });
  onCleanup(interval(() => setTick((n) => n + 1), 60_000));
  function cls(): ProfileCardSlots {
    return parts(profileCardStyles({ variant: props.variant }), props.classes);
  }
  function localTime(): string | undefined {
    tick();
    if (props.timeZone === undefined) return undefined;
    if (local()) return clock().format(new Date());
    return props.now === undefined ? undefined : clock().format(toDate(props.now));
  }
  function nameContent(): Child {
    return props.person.name;
  }
  return (
    <section
      class={arc(cls().root, props.class, props.className)}
      id={props.id}
      data-slot="profile-card"
      data-variant={props.variant ?? "card"}
      aria-label={props.loading === true || props.missing === true ? undefined : props.person.name}
      aria-busy={props.loading === true ? "true" : undefined}
    >
      <Show
        when={props.missing !== true}
        fallback={
          <div class={cls().missing} data-slot="profile-card-missing">
            <span class={cls().missingIcon} aria-hidden="true">
              <UserX />
            </span>
            <p class={cls().missingText}>{messages().personMissing}</p>
          </div>
        }
      >
        <Show
          when={props.loading !== true}
          fallback={
            <>
              <div class={cls().header} data-slot="profile-card-header">
                <Skeleton class={cls().skeletonAvatar} />
                <div class={cls().identity}>
                  <Skeleton class={cls().skeletonName} />
                  <Skeleton class={cls().skeletonLine} />
                </div>
              </div>
              <div class={cls().actions}>
                <Skeleton class={cls().skeletonAction} />
                <Skeleton class={cls().skeletonAction} />
              </div>
              <div class={arc(cls().contacts, cls().section)}>
                <div class={cls().contact}>
                  <Skeleton class={cls().skeletonIcon} />
                  <div class={cls().contactBody}>
                    <Skeleton class={cls().skeletonMeta} />
                    <Skeleton class={cls().skeletonValue} />
                  </div>
                </div>
                <div class={cls().contact}>
                  <Skeleton class={cls().skeletonIcon} />
                  <div class={cls().contactBody}>
                    <Skeleton class={cls().skeletonMeta} />
                    <Skeleton class={cls().skeletonValue} />
                  </div>
                </div>
              </div>
            </>
          }
        >
          <div class={cls().header} data-slot="profile-card-header">
            <PersonAvatar
              class={cls().avatar}
              slot="profile-card-avatar"
              person={props.person}
              size="lg"
            >
              <Show when={props.presence}>
                {(presence: () => Presence) => (
                  <PresenceDot presence={presence()} anchored label={false} />
                )}
              </Show>
            </PersonAvatar>
            <div class={cls().identity} data-slot="profile-card-identity">
              {props.renders?.name === undefined ? (
                <h2 class={cls().name} data-slot="profile-card-name">
                  {nameContent()}
                </h2>
              ) : (
                rendered(
                  props.renders.name,
                  { class: cls().name, "data-slot": "profile-card-name" },
                  nameContent(),
                )
              )}
              <Given part={props.title}>
                {(title) => (
                  <p class={cls().title} data-slot="profile-card-title">
                    {title()}
                  </p>
                )}
              </Given>
            </div>
          </div>
          <Show when={props.presence}>
            {(presence: () => Presence) => (
              <PresenceStatus
                class={cls().presence}
                presence={presence()}
                status={props.status}
                now={props.now}
              />
            )}
          </Show>
          <Given part={props.actions}>
            {(actions) => (
              <div class={cls().actions} data-slot="profile-card-actions">
                {actions()}
              </div>
            )}
          </Given>
          <Show when={(props.contacts ?? []).length > 0 || props.timeZone !== undefined}>
            <ul
              class={arc(cls().contacts, cls().section)}
              data-slot="profile-card-contacts"
              aria-label={messages().contactDetails}
            >
              <For each={() => props.contacts ?? []}>
                {(contact: ProfileContact) => (
                  <li class={cls().contact} data-slot="profile-card-contact">
                    <Show when={contact.icon !== undefined}>
                      <span class={cls().contactIcon} aria-hidden="true">
                        {contact.icon}
                      </span>
                    </Show>
                    <span class={cls().contactBody}>
                      <span class={cls().contactLabel}>{contact.label}</span>
                      <span class={cls().contactValue}>
                        <Show when={contact.href !== undefined} fallback={contact.value}>
                          <a href={contact.href}>{contact.value}</a>
                        </Show>
                      </span>
                    </span>
                  </li>
                )}
              </For>
              <Show when={props.timeZone !== undefined}>
                <li class={cls().contact} data-slot="profile-card-time">
                  <span class={cls().contactIcon} aria-hidden="true">
                    <Clock />
                  </span>
                  <span class={cls().contactBody}>
                    <span class={cls().contactLabel}>{messages().localTime}</span>
                    <span class={cls().contactValue}>
                      {localTime() === undefined
                        ? props.timeZone
                        : messages().timeIn(localTime() ?? "", props.timeZone ?? "")}
                    </span>
                  </span>
                </li>
              </Show>
            </ul>
          </Show>
          <Given part={props.about}>
            {(about) => (
              <div class={cls().section} data-slot="profile-card-about">
                <h3 class={cls().sectionHeading}>{messages().about}</h3>
                <p class={arc(cls().about, layout.flush)}>{about()}</p>
              </div>
            )}
          </Given>
        </Show>
      </Show>
    </section>
  );
}

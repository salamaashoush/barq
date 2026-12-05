import { type Child, Show, children } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ChevronRight } from "@barqjs/lucide/icons/chevron-right";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@barqjs/ui/collapsible";

import { type Customisable, Given, parts } from "@barqjs/arc";
import {
  arcLayer as arc,
  bg,
  control,
  edge,
  expandChevron,
  fg,
  focus,
  gap,
  glyph,
  layout,
  motion,
  rounded,
  space,
  square,
  truncate,
  type,
} from "@barqjs/arc/style";

export const paneStyles = variants({
  slots: {
    root: arc(layout.column, layout.minZero, {
      blockSize: "100%",
      minBlockSize: "0px",
    }),
    header: arc(layout.row, layout.noShrink, gap[1], edge.bottom, {
      boxSizing: "border-box",
      blockSize: space.x9,
      paddingInlineStart: space.x3,
      paddingInlineEnd: space.x2,
    }),
    title: arc(fg.muted, layout.grow, layout.minZero, truncate, {
      fontSize: "0.6875rem",
      fontWeight: 600,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      lineHeight: 1.2,
      userSelect: "none",
    }),
    headerActions: arc(layout.inlineRow, layout.noShrink, gap[0.5], {
      "&[data-reveal]": {
        opacity: "0.72",
        transitionProperty: "opacity",
        transitionDuration: "var(--duration-fast, 120ms)",
      },
      "[data-slot=pane]:hover &[data-reveal], [data-slot=pane]:focus-within &[data-reveal]": {
        opacity: "1",
      },
    }),
    sticky: arc(layout.noShrink, layout.minZero),
    body: arc(layout.grow, layout.minZeroBlock, layout.scrollBlock),
    footer: arc(layout.noShrink, edge.top),
  },
});

export type PaneSlots = ReturnType<typeof paneStyles>;

export interface PaneHeaderProps extends Customisable<
  Pick<PaneSlots, "header" | "title" | "headerActions">
> {
  title: Child;
  actions?: Child;
  /** Dim header actions until the enclosing pane is hovered or focused. @default false */
  revealActions?: boolean;
  id?: string;
}

/**
 * A side bar view's header, as tall as an editor's tab row: the view's name
 * and its actions. It draws no surface of its own, so it sits on whatever the
 * side bar is.
 */
export function PaneHeader(props: PaneHeaderProps) {
  function cls() {
    return parts(paneStyles(), props.classes);
  }
  return (
    <div
      class={arc(cls().header, props.class, props.className)}
      id={props.id}
      data-slot="pane-header"
    >
      <span class={cls().title} data-slot="pane-title">
        {props.title}
      </span>
      <Given part={props.actions}>
        {(actions) => (
          <div
            class={cls().headerActions}
            data-slot="pane-header-actions"
            data-reveal={props.revealActions === true ? "" : undefined}
          >
            {actions()}
          </div>
        )}
      </Given>
    </div>
  );
}

export interface PaneProps extends Customisable<PaneSlots> {
  /** Shorthand to render a `PaneHeader` at the top of the pane. */
  title?: Child;
  /** Compact right-aligned actions inside the `PaneHeader`. */
  actions?: Child;
  revealActions?: boolean;
  /** Non-scrolling content pinned directly under the header (search, summary strip, filter bar). */
  sticky?: Child;
  /** Non-scrolling footer pinned to the bottom of the pane. */
  footer?: Child;
  children?: Child;
  "aria-label"?: string;
  id?: string;
}

/**
 * Full-height workbench sidebar pane with a unified 32px header, optional
 * non-scrolling sub-header, scrolling body, and optional footer.
 */
export function Pane(props: PaneProps) {
  function cls(): PaneSlots {
    return parts(paneStyles(), props.classes);
  }
  return (
    <div
      class={arc(cls().root, props.class, props.className)}
      id={props.id}
      role={props["aria-label"] !== undefined ? "region" : undefined}
      aria-label={props["aria-label"]}
      data-slot="pane"
    >
      <Given part={props.title}>
        {(title) => (
          <PaneHeader
            title={title()}
            actions={props.actions}
            revealActions={props.revealActions}
            classes={{
              header: cls().header,
              title: cls().title,
              headerActions: cls().headerActions,
            }}
          />
        )}
      </Given>
      <Given part={props.sticky}>
        {(sticky) => (
          <div class={cls().sticky} data-slot="pane-sticky">
            {sticky()}
          </div>
        )}
      </Given>
      <div class={cls().body} data-slot="pane-body">
        {props.children}
      </div>
      <Given part={props.footer}>
        {(footer) => (
          <div class={cls().footer} data-slot="pane-footer">
            {footer()}
          </div>
        )}
      </Given>
    </div>
  );
}

export const paneSectionStyles = variants({
  slots: {
    root: arc(layout.column, layout.minZero, {
      borderBlockStart: "1px solid var(--border)",
      "&:first-child": {
        borderBlockStart: "none",
      },
      "&[data-divided=false]": {
        borderBlockStart: "none",
      },
    }),
    bar: arc(layout.row, layout.noShrink, gap[1], motion.colours, {
      minBlockSize: "1.625rem",
      paddingInline: space.x2,
      "&:hover": {
        backgroundColor: "color-mix(in oklab, var(--muted) 50%, transparent)",
      },
    }),
    trigger: arc(control.bare, layout.row, layout.grow, layout.minZero, gap[1], focus.inset, {
      minBlockSize: "1.625rem",
      padding: "0px",
      textAlign: "start",
      cursor: "pointer",
    }),
    staticTrigger: arc(layout.row, layout.grow, layout.minZero, gap[1], {
      minBlockSize: "1.625rem",
    }),
    chevron: arc(layout.noShrink, glyph.sm, fg.muted, expandChevron, {
      inlineSize: "0.75rem",
      blockSize: "0.75rem",
    }),
    title: arc(fg.muted, truncate, {
      fontSize: "0.6875rem",
      fontWeight: 600,
      letterSpacing: "0.05em",
      textTransform: "uppercase",
      lineHeight: 1.2,
      userSelect: "none",
    }),
    count: arc(layout.noShrink, type.numeric, fg.muted, bg.sunken, rounded.full, {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      minInlineSize: "1.125rem",
      blockSize: "1rem",
      paddingInline: "0.3125rem",
      fontSize: "0.625rem",
      fontWeight: 500,
      lineHeight: 1,
    }),
    actions: arc(layout.inlineRow, layout.noShrink, gap[0.5]),
    content: arc(layout.minZero, {
      "& > [data-slot=empty-state]": {
        alignItems: "center",
        textAlign: "center",
        paddingInline: space.x3,
        paddingBlock: space.x4,
      },
      "& > [data-slot=empty-state] > [data-slot=empty-header]": {
        justifyItems: "center",
        textAlign: "center",
      },
      "& > [data-slot=empty-state] > :is([data-slot=empty-state-body], [data-slot=empty-content])":
        {
          alignItems: "center",
          justifyContent: "center",
          paddingInlineStart: "0px",
        },
      "&[data-padded]": {
        paddingInline: space.x3,
        paddingBlock: space.x2,
      },
      "&[data-list]": {
        paddingInline: space.x1,
        paddingBlock: space.x1,
      },
    }),
  },
});

export type PaneSectionSlots = ReturnType<typeof paneSectionStyles>;

export interface PaneSectionProps extends Customisable<PaneSectionSlots> {
  title: Child;
  count?: number;
  /** Hide count pill when `count === 0`. @default true */
  hideZeroCount?: boolean;
  /** Right-aligned compact actions (rendered as sibling of trigger so clicking does not toggle). */
  actions?: Child;
  /** Whether the section can collapse. @default true */
  collapsible?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Inner body spacing: `"flush"` (none), `"list"` (4px inset for `PaneRow`s), or `"padded"` (form content). @default "flush" */
  bodyPadding?: "flush" | "list" | "padded";
  /** Show top hairline divider. @default true */
  divided?: boolean;
  /** Optional max height with internal vertical scrolling (e.g. `"16rem"`). */
  maxBodyHeight?: string;
  children?: Child;
  id?: string;
}

/**
 * Collapsible VS Code / Zed–style IDE sidebar accordion section with a bare
 * rotating chevron, uppercase 11px label, optional `tabular-nums` count pill,
 * and sibling right-aligned actions.
 */
export function PaneSection(props: PaneSectionProps) {
  function cls(): PaneSectionSlots {
    return parts(paneSectionStyles(), props.classes);
  }
  function showCount(): boolean {
    if (props.count === undefined) return false;
    return props.hideZeroCount === false || props.count > 0;
  }
  function bodyStyle(): Record<string, string> | undefined {
    if (!props.maxBodyHeight) return undefined;
    return { maxBlockSize: props.maxBodyHeight, overflowY: "auto" };
  }

  return (
    <Show
      when={props.collapsible !== false}
      fallback={
        <section
          class={arc(cls().root, props.class, props.className)}
          id={props.id}
          data-slot="pane-section"
          data-divided={props.divided === false ? "false" : undefined}
        >
          <div class={cls().bar} data-slot="pane-section-bar">
            <div class={cls().staticTrigger}>
              <span class={cls().title} data-slot="pane-section-title">
                {props.title}
              </span>
              <Show when={showCount()}>
                <span class={cls().count} data-slot="pane-section-count">
                  {props.count}
                </span>
              </Show>
            </div>
            <Given part={props.actions}>
              {(actions) => (
                <div class={cls().actions} data-slot="pane-section-actions">
                  {actions()}
                </div>
              )}
            </Given>
          </div>
          <div
            class={cls().content}
            data-slot="pane-section-content"
            data-padded={props.bodyPadding === "padded" ? "" : undefined}
            data-list={props.bodyPadding === "list" ? "" : undefined}
            style={bodyStyle()}
          >
            {props.children}
          </div>
        </section>
      }
    >
      <Collapsible
        open={props.open}
        defaultOpen={props.defaultOpen ?? true}
        onOpenChange={props.onOpenChange}
        class={arc(cls().root, props.class, props.className)}
        id={props.id}
        data-slot="pane-section"
        data-divided={props.divided === false ? "false" : undefined}
      >
        <div class={cls().bar} data-slot="pane-section-bar">
          <CollapsibleTrigger class={cls().trigger} data-slot="pane-section-trigger">
            <ChevronRight class={cls().chevron} aria-hidden="true" />
            <span class={cls().title} data-slot="pane-section-title">
              {props.title}
            </span>
            <Show when={showCount()}>
              <span class={cls().count} data-slot="pane-section-count">
                {props.count}
              </span>
            </Show>
          </CollapsibleTrigger>
          <Given part={props.actions}>
            {(actions) => (
              <div class={cls().actions} data-slot="pane-section-actions">
                {actions()}
              </div>
            )}
          </Given>
        </div>
        <CollapsibleContent>
          <div
            class={cls().content}
            data-slot="pane-section-content"
            data-padded={props.bodyPadding === "padded" ? "" : undefined}
            data-list={props.bodyPadding === "list" ? "" : undefined}
            style={bodyStyle()}
          >
            {props.children}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </Show>
  );
}

export const paneRowStyles = variants({
  slots: {
    group: arc(layout.column, layout.minZero),
    row: arc(layout.row, layout.minZero, gap[1.5], rounded.sm, motion.colours, {
      position: "relative",
      minBlockSize: "1.75rem",
      paddingInline: space.x2,
      paddingBlock: space.x0_5,
      "--pane-row-bg": "var(--background)",
      "&[data-density=double]": {
        minBlockSize: "2.375rem",
        paddingBlock: "0.3125rem",
        alignItems: "flex-start",
      },
      "&[data-interactive]:not([data-active]):is(:hover, :focus-within, [data-actions-open])": {
        "--pane-row-bg": "color-mix(in oklab, var(--muted) 65%, var(--background))",
        backgroundColor: "var(--pane-row-bg)",
      },
      "&[data-active]": {
        "--pane-row-bg": "var(--muted)",
        backgroundColor: "var(--pane-row-bg)",
      },
    }),
    chevronBtn: arc(
      control.bare,
      layout.inlineCentre,
      layout.noShrink,
      square.x4,
      fg.muted,
      focus.inset,
      rounded.xs,
      {
        cursor: "pointer",
        "&:hover": {
          color: "var(--foreground)",
        },
        "& svg": {
          inlineSize: "0.75rem",
          blockSize: "0.75rem",
        },
      },
    ),
    chevronIcon: arc(expandChevron),
    icon: arc(layout.inlineCentre, layout.noShrink, glyph.sm, fg.muted, {
      "[data-density=double] &": {
        marginBlockStart: "0.1875rem",
      },
    }),
    main: arc(layout.row, layout.grow, layout.minZero, gap[1.5], {
      "&[data-stacked]": {
        flexDirection: "column",
        alignItems: "stretch",
        gap: "0.0625rem",
      },
    }),
    mainBtn: arc(control.bare, layout.row, layout.grow, layout.minZero, gap[1.5], focus.inset, {
      textAlign: "start",
      cursor: "pointer",
      "&[data-stacked]": {
        flexDirection: "column",
        alignItems: "stretch",
        gap: "0.0625rem",
      },
    }),
    titleLine: arc(layout.row, layout.minZero, gap[1.5], {
      inlineSize: "100%",
    }),
    title: arc(truncate, {
      fontSize: "0.8125rem",
      fontWeight: 500,
      lineHeight: 1.35,
      color: "var(--foreground)",
      minInlineSize: "0px",
    }),
    secondary: arc(fg.muted, truncate, {
      fontSize: "0.71875rem",
      lineHeight: 1.35,
      minInlineSize: "0px",
    }),
    meta: arc(layout.noShrink, layout.pushEnd, type.numeric, fg.muted, {
      fontSize: "0.75rem",
      lineHeight: 1.35,
      whiteSpace: "nowrap",
      "[data-slot=pane-row]:is(:hover, :focus-within, [data-actions-open])[data-has-actions] &": {
        opacity: "0",
      },
    }),
    actions: arc(layout.inlineRow, layout.noShrink, gap[0.5], {
      position: "absolute",
      insetBlock: "0px",
      insetInlineEnd: "0.25rem",
      paddingInlineStart: "1rem",
      background:
        "linear-gradient(to right, transparent, var(--pane-row-bg, var(--background)) 0.875rem)",
      opacity: "0",
      pointerEvents: "none",
      transitionProperty: "opacity",
      transitionDuration: "var(--duration-fast, 120ms)",
      "[data-slot=pane-row]:is(:hover, :focus-within, [data-actions-open]) &": {
        opacity: "1",
        pointerEvents: "auto",
      },
    }),
    detail: arc(layout.column, layout.minZero, {
      marginInlineStart: "0.9375rem",
      paddingInlineStart: space.x3,
      paddingInlineEnd: space.x2,
      paddingBlock: space.x1,
      borderInlineStart: "1px solid var(--border)",
    }),
  },
});

export type PaneRowSlots = ReturnType<typeof paneRowStyles>;

export interface PaneRowProps extends Customisable<PaneRowSlots> {
  title: Child;
  /** Optional inline or stacked secondary text. */
  secondary?: Child;
  /** Single-line (`28px`) or compact two-line (`38-40px`). @default "single" */
  density?: "single" | "double";
  /** Bare leading icon or dot (no border or square container). */
  icon?: Child;
  /** Flush-right `tabular-nums` metric (balance, count, timestamp, duration). */
  meta?: Child;
  /** Right-pinned hover/focus-revealed actions that overlay `meta` with zero layout shift. */
  actions?: Child;
  /** Keep hover actions visible (e.g. while an attached menu is open). */
  actionsOpen?: boolean;
  /** Selected / active item highlight matching `TreeView`. */
  active?: boolean;
  /** Optional bare disclosure chevron for expanding `detail`. */
  expanded?: boolean;
  onToggleExpand?: () => void;
  expandLabel?: string;
  /** Content rendered indented under the row when `expanded` is true. */
  detail?: Child;
  /** Makes the row body clickable. */
  onPress?: () => void;
  isDisabled?: boolean;
  titleText?: string;
  id?: string;
}

/**
 * Dense IDE sidebar row with bare inline disclosure chevron, bare leading icon,
 * flush-right `tabular-nums` metric, and non-shifting overlay hover actions.
 */
export function PaneRow(props: PaneRowProps) {
  function cls(): PaneRowSlots {
    return parts(paneRowStyles(), props.classes);
  }
  const actions = children(() => props.actions);
  function stacked(): boolean {
    return props.density === "double";
  }
  function interactive(): boolean {
    return props.onPress !== undefined || props.onToggleExpand !== undefined || !actions.isEmpty();
  }

  function content() {
    return (
      <>
        <span class={cls().titleLine}>
          <span class={cls().title} title={props.titleText}>
            {props.title}
          </span>
          <Show when={!stacked()}>
            <Given part={props.secondary}>
              {(secondary) => <span class={cls().secondary}>{secondary()}</span>}
            </Given>
          </Show>
        </span>
        <Show when={stacked()}>
          <Given part={props.secondary}>
            {(secondary) => <span class={cls().secondary}>{secondary()}</span>}
          </Given>
        </Show>
      </>
    );
  }

  return (
    <div class={cls().group} id={props.id} data-slot="pane-row-group">
      <div
        class={arc(cls().row, props.class, props.className)}
        data-slot="pane-row"
        data-density={props.density ?? "single"}
        data-active={props.active === true ? "" : undefined}
        data-interactive={interactive() ? "" : undefined}
        data-has-actions={actions.isEmpty() ? undefined : ""}
        data-actions-open={props.actionsOpen === true ? "" : undefined}
      >
        <Show when={props.onToggleExpand !== undefined}>
          <button
            type="button"
            class={cls().chevronBtn}
            aria-expanded={props.expanded === true}
            aria-label={props.expandLabel ?? "Toggle details"}
            onClick={(e: MouseEvent) => {
              e.stopPropagation();
              props.onToggleExpand?.();
            }}
          >
            <ChevronRight class={cls().chevronIcon} aria-hidden="true" />
          </button>
        </Show>
        <Given part={props.icon}>
          {(icon) => (
            <span class={cls().icon} data-slot="pane-row-icon">
              {icon()}
            </span>
          )}
        </Given>
        <Show
          when={props.onPress !== undefined}
          fallback={
            <div class={cls().main} data-stacked={stacked() ? "" : undefined}>
              {content()}
            </div>
          }
        >
          <button
            type="button"
            class={cls().mainBtn}
            data-stacked={stacked() ? "" : undefined}
            disabled={props.isDisabled}
            onClick={() => props.onPress?.()}
          >
            {content()}
          </button>
        </Show>
        <Given part={props.meta}>
          {(meta) => (
            <span class={cls().meta} data-slot="pane-row-meta">
              {meta()}
            </span>
          )}
        </Given>
        <Show when={!actions.isEmpty()}>
          <div class={cls().actions} data-slot="pane-row-actions">
            {actions()}
          </div>
        </Show>
      </div>
      <Show when={props.expanded === true}>
        <Given part={props.detail}>
          {(detail) => (
            <div class={cls().detail} data-slot="pane-row-detail">
              {detail()}
            </div>
          )}
        </Given>
      </Show>
    </div>
  );
}

export const paneSummaryStyles = variants({
  slots: {
    root: arc(layout.column, layout.noShrink, layout.minZero, bg.sunken, edge.bottom, gap[2], {
      paddingInline: space.x3,
      paddingBlock: space.x2_5,
    }),
    top: arc(layout.row, layout.between, layout.minZero, gap[1.5]),
    identity: arc(layout.row, layout.minZero, gap[1.5]),
    title: arc(truncate, {
      fontSize: "0.8125rem",
      fontWeight: 600,
      lineHeight: 1.25,
      color: "var(--foreground)",
    }),
    badge: arc(layout.noShrink, fg.muted, rounded.full, {
      display: "inline-flex",
      alignItems: "center",
      paddingInline: "0.4375rem",
      blockSize: "1.125rem",
      fontSize: "0.6875rem",
      fontWeight: 500,
      backgroundColor: "var(--background)",
      border: "1px solid var(--border)",
    }),
    subtitleRow: arc(layout.row, layout.minZero, gap[1]),
    subtitle: arc(fg.muted, truncate, {
      fontFamily: "var(--font-mono)",
      fontSize: "0.71875rem",
      lineHeight: 1.3,
    }),
    metricBlock: arc(layout.column, layout.minZero, {
      gap: "0.125rem",
    }),
    metric: arc(type.numeric, {
      fontSize: "1.125rem",
      fontWeight: 600,
      letterSpacing: "-0.02em",
      lineHeight: 1.15,
      color: "var(--foreground)",
    }),
    metricMeta: arc(type.numeric, fg.muted, {
      fontSize: "0.6875rem",
      lineHeight: 1.3,
    }),
    actions: arc(layout.row, layout.minZero, gap[1.5], {
      "& > *": {
        flex: "1 1 0%",
      },
    }),
  },
});

export type PaneSummarySlots = ReturnType<typeof paneSummaryStyles>;

export interface PaneSummaryProps extends Customisable<PaneSummarySlots> {
  indicator?: Child;
  title: Child;
  badge?: Child;
  subtitle?: Child;
  subtitleAction?: Child;
  metric?: Child;
  metricMeta?: Child;
  actions?: Child;
  id?: string;
}

/**
 * Flush full-bleed sunken summary strip for active sidebar context (active
 * account, active network) without double-bordered floating card chrome.
 */
export function PaneSummary(props: PaneSummaryProps) {
  function cls(): PaneSummarySlots {
    return parts(paneSummaryStyles(), props.classes);
  }
  const metric = children(() => props.metric);
  const metricMeta = children(() => props.metricMeta);
  return (
    <div
      class={arc(cls().root, props.class, props.className)}
      id={props.id}
      data-slot="pane-summary"
    >
      <div class={cls().top}>
        <div class={cls().identity}>
          {props.indicator}
          <span class={cls().title}>{props.title}</span>
        </div>
        <Given part={props.badge}>{(badge) => <span class={cls().badge}>{badge()}</span>}</Given>
      </div>
      <Given part={props.subtitle}>
        {(subtitle) => (
          <div class={cls().subtitleRow}>
            <span class={cls().subtitle}>{subtitle()}</span>
            {props.subtitleAction}
          </div>
        )}
      </Given>
      <Show when={!metric.isEmpty() || !metricMeta.isEmpty()}>
        <div class={cls().metricBlock}>
          <Show when={!metric.isEmpty()}>
            <span class={cls().metric}>{metric()}</span>
          </Show>
          <Show when={!metricMeta.isEmpty()}>
            <span class={cls().metricMeta}>{metricMeta()}</span>
          </Show>
        </div>
      </Show>
      <Given part={props.actions}>
        {(actions) => <div class={cls().actions}>{actions()}</div>}
      </Given>
    </div>
  );
}

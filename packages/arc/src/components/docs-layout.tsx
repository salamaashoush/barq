import { type Child, Show, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ArrowLeft } from "@barqjs/lucide/icons/arrow-left";
import { ArrowRight } from "@barqjs/lucide/icons/arrow-right";
import { Check } from "@barqjs/lucide/icons/check";
import { Copy } from "@barqjs/lucide/icons/copy";
import { FileText } from "@barqjs/lucide/icons/file-text";
import { Button } from "@barqjs/ui/button";
import { on } from "@barqjs/ui/conditions";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import {
  edge,
  fg,
  focus,
  gap,
  glyph,
  interaction,
  layout,
  place,
  space,
  surface,
  truncate,
  type,
} from "../style/index.ts";

// --- PrevNextNav --------------------------------------------------------------

export interface PageNeighbour {
  title: string;
  href: string;
  group?: string;
}

const stickyRail = arc(layout.sticky, layout.scrollBlock, {
  top: "var(--docs-sticky-top, 1rem)",
  maxHeight: "calc(100dvh - 2rem)",
});

export const docsLayoutStyles = variants({
  slots: {
    root: arc(layout.track, layout.gridStart, layout.minZero, layout.fill, gap[8]),
    sidebar: arc({
      display: { default: "none", [on.lg]: "block" },
    }),
    main: arc(layout.column, layout.minZero, gap[6], { maxWidth: "48rem", width: "100%" }),
    header: arc(layout.column, gap[3], edge.bottom, { paddingBlockEnd: space.x4 }),
    headerTop: arc(layout.row, layout.between, layout.wrap, gap[3], { alignItems: "flex-start" }),
    headerContent: arc(layout.column, gap[1], layout.minZero, layout.grow, { flexBasis: "18rem" }),
    toc: arc({
      display: { default: "none", [on.xl]: "block" },
    }),
    prevNext: arc(edge.top, layout.row, layout.wrap, gap[4], {
      marginBlockStart: space.x8,
      paddingBlockStart: space.x6,
    }),
    navCard: arc(
      surface.card,
      interaction.hoverEdge,
      focus.visible,
      layout.column,
      gap[1],
      layout.grow,
      layout.minZero,
      place.paddedBar,
      {
        flexBasis: "14rem",
        paddingBlock: space.x3,
        textDecorationLine: "none",
      },
    ),
    navCardNext: arc({ alignItems: "flex-end", textAlign: "end" }),
    navDirection: arc(layout.row, gap[1], type.meta, glyph.sm),
    navTitle: arc(type.label, truncate, fg.default),
    navSpacer: arc(layout.grow, { flexBasis: "14rem" }),
    copyGroup: arc(layout.row, layout.wrap, gap[2]),
  },
  variants: {
    hasSidebar: {
      true: {
        root: arc({ [on.lg]: { gridTemplateColumns: "16rem minmax(0, 1fr)" } }),
      },
      false: {},
    },
    hasToc: {
      true: {
        root: arc({ [on.xl]: { gridTemplateColumns: "minmax(0, 1fr) 14rem" } }),
      },
      false: {},
    },
    sticky: {
      true: {
        sidebar: stickyRail,
        toc: stickyRail,
      },
      false: {},
    },
  },
  compound: [
    {
      when: { hasSidebar: true, hasToc: true },
      use: {
        root: arc({ [on.xl]: { gridTemplateColumns: "16rem minmax(0, 1fr) 14rem" } }),
      },
    },
    {
      when: { hasSidebar: false, hasToc: false },
      use: {
        main: arc({ marginInline: "auto" }),
      },
    },
  ],
  defaults: { hasSidebar: false, hasToc: false, sticky: true },
});

export type DocsLayoutSlots = ReturnType<typeof docsLayoutStyles>;

export interface PrevNextNavProps extends Customisable<DocsLayoutSlots> {
  previous?: PageNeighbour;
  next?: PageNeighbour;
  previousLabel?: string;
  nextLabel?: string;
  /** Optional custom link renderer for router integration. */
  renderLink?: (neighbour: PageNeighbour, children: Child, className: string) => Child;
}

/** Previous / Next article navigation cards at the foot of a documentation page. */
export function PrevNextNav(props: PrevNextNavProps) {
  function cls(): DocsLayoutSlots {
    return parts(docsLayoutStyles(), props.classes);
  }

  function renderItem(neighbour: PageNeighbour, direction: "prev" | "next"): Child {
    const cardCls = direction === "next" ? arc(cls().navCard, cls().navCardNext) : cls().navCard;
    function renderContent(): Child {
      return (
        <>
          <span class={cls().navDirection}>
            <Show when={direction === "prev"}>
              <ArrowLeft aria-hidden="true" />
            </Show>
            <span>
              {direction === "prev"
                ? (props.previousLabel ?? "Previous")
                : (props.nextLabel ?? "Next")}
            </span>
            <Show when={direction === "next"}>
              <ArrowRight aria-hidden="true" />
            </Show>
          </span>
          <span class={cls().navTitle}>{neighbour.title}</span>
        </>
      );
    }
    if (props.renderLink !== undefined) {
      return props.renderLink(neighbour, renderContent(), cardCls);
    }
    return (
      <a href={neighbour.href} class={cardCls}>
        {renderContent()}
      </a>
    );
  }

  return (
    <Show when={props.previous !== undefined || props.next !== undefined}>
      <nav
        aria-label="Previous and next pages"
        class={arc(cls().prevNext, props.class, props.className)}
        data-slot="prev-next-nav"
      >
        <Show when={props.previous !== undefined} fallback={<span class={cls().navSpacer} />}>
          {props.previous !== undefined ? renderItem(props.previous, "prev") : null}
        </Show>
        <Show when={props.next !== undefined} fallback={<span class={cls().navSpacer} />}>
          {props.next !== undefined ? renderItem(props.next, "next") : null}
        </Show>
      </nav>
    </Show>
  );
}

// --- CopyPageActions ----------------------------------------------------------

export interface CopyPageActionsProps extends Customisable<DocsLayoutSlots> {
  /** Markdown source copied to the clipboard on click. */
  markdown: string | (() => string);
  /** Optional raw `.md` URL for "View as Markdown". */
  markdownHref?: string;
  copyLabel?: string;
  copiedLabel?: string;
  viewMarkdownLabel?: string;
}

/**
 * Documentation header actions: "Copy page" (copies raw Markdown for LLMs or
 * notes) alongside an optional "View as Markdown" link.
 */
export function CopyPageActions(props: CopyPageActionsProps) {
  const [copied, setCopied] = createSignal(false, { ownedWrite: true });

  function cls(): DocsLayoutSlots {
    return parts(docsLayoutStyles(), props.classes);
  }

  function handleCopy(): void {
    if (typeof navigator === "undefined" || navigator.clipboard === undefined) return;
    const text = typeof props.markdown === "function" ? props.markdown() : props.markdown;
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  }

  return (
    <div class={arc(cls().copyGroup, props.class, props.className)} data-slot="copy-page-actions">
      <Button type="button" variant="outline" size="sm" onPress={handleCopy}>
        <Show when={copied()} fallback={<Copy aria-hidden="true" />}>
          <Check aria-hidden="true" />
        </Show>
        {copied() ? (props.copiedLabel ?? "Copied") : (props.copyLabel ?? "Copy page")}
      </Button>
      <Show when={props.markdownHref !== undefined}>
        <Button variant="ghost" size="sm" href={props.markdownHref}>
          <FileText aria-hidden="true" />
          {props.viewMarkdownLabel ?? "View as Markdown"}
        </Button>
      </Show>
    </div>
  );
}

// --- DocsLayout ---------------------------------------------------------------

export interface DocsLayoutProps extends Customisable<DocsLayoutSlots> {
  /** Left sidebar navigation (e.g. `<SideNav />`). */
  sidebar?: Child;
  /** Breadcrumbs or eyebrow rendered above the article title. */
  breadcrumbs?: Child;
  /** Article title & description block. */
  header?: Child;
  /** Header actions (e.g. `<CopyPageActions />`). */
  actions?: Child;
  /** Right sticky outline (e.g. `<TableOfContents />`). */
  toc?: Child;
  /** Pin the sidebar and table of contents while scrolling. @default true */
  sticky?: boolean;
  previous?: PageNeighbour;
  next?: PageNeighbour;
  renderNeighbourLink?: PrevNextNavProps["renderLink"];
  children: Child;
  id?: string;
}

/**
 * Three-column documentation layout combining a sticky left navigation rail,
 * centered readable article column with optional header actions and prev/next
 * footer cards, and a right sticky table of contents.
 */
export function DocsLayout(props: DocsLayoutProps) {
  function cls(): DocsLayoutSlots {
    return parts(
      docsLayoutStyles({
        hasSidebar: props.sidebar !== undefined,
        hasToc: props.toc !== undefined,
        sticky: props.sticky !== false,
      }),
      props.classes,
    );
  }

  return (
    <div
      id={props.id}
      class={arc(cls().root, props.class, props.className)}
      data-slot="docs-layout"
    >
      <Show when={props.sidebar !== undefined}>
        <aside class={cls().sidebar} aria-label="Documentation navigation" data-slot="docs-sidebar">
          {props.sidebar}
        </aside>
      </Show>

      <article class={cls().main} data-slot="docs-main">
        <Show
          when={
            props.breadcrumbs !== undefined ||
            props.header !== undefined ||
            props.actions !== undefined
          }
        >
          <header class={cls().header}>
            <Show when={props.breadcrumbs !== undefined}>{props.breadcrumbs}</Show>
            <div class={cls().headerTop}>
              <Show when={props.header !== undefined}>
                <div class={cls().headerContent}>{props.header}</div>
              </Show>
              <Show when={props.actions !== undefined}>{props.actions}</Show>
            </div>
          </header>
        </Show>

        {props.children}

        <PrevNextNav
          previous={props.previous}
          next={props.next}
          renderLink={props.renderNeighbourLink}
        />
      </article>

      <Show when={props.toc !== undefined}>
        <aside class={cls().toc} aria-label="On this page" data-slot="docs-toc">
          {props.toc}
        </aside>
      </Show>
    </div>
  );
}

import {
  type Child,
  type ChildrenReturn,
  For,
  Show,
  children,
  createMemo,
  createSignal,
  onCleanup,
  onSettled,
  untrack,
} from "@barqjs/core";
import { variants } from "@barqjs/css";
import { isFocusable } from "@barqjs/aria/dom";
import type { PressEvent } from "@barqjs/aria/interactions";
import { focusableWalker } from "@barqjs/aria/focus";
import { ChevronDown } from "@barqjs/lucide/icons/chevron-down";
import { Ellipsis } from "@barqjs/lucide/icons/ellipsis";
import { Maximize2 } from "@barqjs/lucide/icons/maximize-2";
import { Minimize2 } from "@barqjs/lucide/icons/minimize-2";
import { Search } from "@barqjs/lucide/icons/search";
import { X } from "@barqjs/lucide/icons/x";
import { persisted } from "@barqjs/primitives/storage";
import { isServer } from "@barqjs/web";
import { Button } from "@barqjs/ui/button";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  type ResizablePanelHandle,
} from "@barqjs/ui/resizable";

import {
  type CommandMenuAction,
  CommandMenu,
  type Customisable,
  Given,
  IconButton,
  Indicator,
  ResponsiveTabs,
  Toolbar,
  keysText,
  openCommandMenu,
  parts,
  useArcMessages,
  useCommands,
} from "@barqjs/arc";
import {
  arcLayer as arc,
  bg,
  edge,
  fg,
  gap,
  layout,
  place,
  rhythm,
  rounded,
  space,
  truncate,
  type,
} from "@barqjs/arc/style";
import * as english from "@barqjs/arc/english";
import { saveBootRecord } from "./workbench-boot.ts";

const WORDS = {
  views: english.views,
  sideBar: english.sideBar,
  workbenchPanel: english.workbenchPanel,
  workbenchCommands: english.workbenchCommands,
  showPart: english.showPart,
  toggleSideBar: english.toggleSideBar,
  togglePanel: english.togglePanel,
  togglePart: english.togglePart,
  maximisePanel: english.maximisePanel,
  restorePanel: english.restorePanel,
  hidePanel: english.hidePanel,
  focusNextPart: english.focusNextPart,
  focusPreviousPart: english.focusPreviousPart,
  commandPalette: english.commandPalette,
  moreActions: english.moreActions,
};

export type WorkbenchFill = "viewport" | "parent";

/** How the title bar fits its width: which ends' items are behind More, and the trigger's width. */
interface TitleBarFit {
  start: boolean;
  end: boolean;
  /** The palette trigger's width, or its icon alone; `natural` until measured. */
  palette: number | "icon" | "natural";
  startNeed: number;
  endNeed: number;
}

/** The title bar's own elements, measured to fit it. */
interface TitleBarParts {
  header?: HTMLElement;
  start?: HTMLElement;
  end?: HTMLElement;
}

const WIDE: TitleBarFit = {
  start: false,
  end: false,
  palette: "natural",
  startNeed: 0,
  endNeed: 0,
};

/** One view of the side bar, chosen from the activity bar. */
export interface WorkbenchView {
  id: string;
  label: string;
  icon: Child;
  /** Runs "Show <label>" from anywhere, as `@barqjs/primitives`' `shortcut` writes keys. */
  keys?: string;
  /** A count on its activity bar button. */
  badge?: number;
  /** Mounted the first time the view is shown, and kept while another is. */
  content: () => Child;
}

/** One tab of the panel under the editor. */
export interface WorkbenchPanel {
  id: string;
  label: string;
  count?: number;
  keys?: string;
  /** At the tab strip's end while the panel is shown, before maximise and close. */
  actions?: () => Child;
  content: () => Child;
}

/** The part beside the editor area on its other side: a preview. */
export interface WorkbenchAside {
  label: string;
  /** Mounted while the aside is open. */
  content: () => Child;
}

export interface WorkbenchBrand {
  /** A small square beside the title: the product's glyph. */
  mark?: Child;
  title: string;
}

export interface WorkbenchProject {
  label: string;
  /** Opens what chooses a project: a dialog, a picker. */
  onPress: () => void;
}

export interface WorkbenchPalette {
  /** @default the command menu's own */
  placeholder?: string;
}

/** What a caller holding the workbench can do to its layout. */
export interface WorkbenchHandle {
  /** Shows the view, unfolding the side bar when it is folded. */
  showView(id: string): void;
  /** The activity bar's press: the shown view again folds the side bar. */
  pressView(id: string): void;
  toggleSideBar(): void;
  /** Shows the panel, opening the panel area when it is closed. */
  showPanel(id: string): void;
  togglePanel(): void;
  toggleMaximisedPanel(): void;
  /** Opens or closes the aside; left out, the other of what it is. */
  toggleAside(open?: boolean): void;
  /** Moves focus to the next shown part, or the previous one, as F6 and Shift+F6 do. */
  focusPart(step: 1 | -1): void;
  sideBarOpen(): boolean;
  panelOpen(): boolean;
  panelMaximised(): boolean;
  asideOpen(): boolean;
}

export const workbenchStyles = variants({
  slots: {
    // A tree anywhere in the workbench runs its rows edge to edge and starts
    // its first glyph on the inset, under the first letter of a pane's title.
    root: arc(layout.track, layout.minZero, layout.clip, bg.page, {
      gridTemplateRows: "auto minmax(0, 1fr) auto",
      "--tree-inset": `calc(${rhythm.inset} - 1px)`,
      "& [data-slot=tree-view-row]": { borderRadius: "0px" },
    }),
    bar: arc(edge.barRule, layout.minZero, place.paddedStrip),
    main: arc(layout.minZero, layout.minZeroBlock, layout.clip, {
      display: "grid",
      gridTemplate: "minmax(0, 1fr) / minmax(0, 1fr)",
      gridRow: "2",
    }),
    status: arc(layout.minZero, { gridRow: "3" }),
    frame: arc(layout.row, layout.minZero, gap[0], place.fill, { alignItems: "stretch" }),
    parts: arc(layout.grow, layout.minZero, edge.start),
    part: arc(layout.column, layout.minZero, place.fill),
    sideBar: arc(bg.sunken),
    // The divider between parts: a hairline that, held under the pointer a
    // moment or dragged, shows the width it can be grabbed by in the accent.
    sash: arc({
      "&::after": {
        transitionProperty: "background-color",
        transitionDuration: "var(--duration-fast, 150ms)",
      },
      '&[data-resize-handle-state="hover"]::after': {
        backgroundColor: "var(--primary)",
        transitionDelay: "300ms",
      },
      '&[data-resize-handle-state="drag"]::after': { backgroundColor: "var(--primary)" },
    }),
    panelBar: arc({}),
    view: arc({
      // A kept view is `hidden`; the column layout applies to the shown one only.
      "&:not([hidden])": {
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: "0px",
      },
    }),
    // Three columns, so the palette's trigger stays in the middle whatever
    // either end holds, as an editor's command centre does. The ends' least
    // widths are measured and set as they change, so the trigger yields
    // room to them rather than drawing over them.
    // Its inset centres the brand's mark over the activity bar's column, which
    // is as wide as this bar is tall.
    titleBar: arc(layout.minZero, bg.sunken, {
      display: "grid",
      gridTemplateColumns:
        "minmax(var(--bar-start, 0px), 1fr) auto minmax(var(--bar-end, 0px), 1fr)",
      alignItems: "center",
      columnGap: space.x2,
      boxSizing: "border-box",
      blockSize: rhythm.header,
      paddingInline: `calc((${rhythm.header} - ${rhythm.control}) / 2)`,
      paddingBlock: "0px",
    }),
    barGroup: arc(layout.row, layout.minZero, gap[1], { position: "relative" }),
    barEnd: arc({ justifyContent: "flex-end" }),
    // What the caller put at an end: in the row while it fits, else behind a
    // More button, opened as a column under it.
    barItems: arc(layout.row, layout.noShrink, gap[1], {
      "&[data-collapsed]:not([data-open])": { display: "none" },
      "&[data-collapsed][data-open]": {
        position: "absolute",
        insetBlockStart: "calc(100% + 0.375rem)",
        insetInlineEnd: "0px",
        zIndex: "var(--z-popover, 40)",
        flexDirection: "column",
        alignItems: "stretch",
        padding: space.x1_5,
        borderRadius: "var(--radius)",
        border: "1px solid var(--border)",
        backgroundColor: "var(--popover, var(--background))",
        boxShadow: "0 8px 24px var(--shadow-color-strong, rgb(0 0 0 / 0.12))",
      },
    }),
    brand: arc(layout.row, layout.noShrink, gap[2]),
    brandMark: arc(layout.inlineCentre, layout.noShrink, rounded.sm, bg.primary, fg.onPrimary, {
      inlineSize: rhythm.control,
      blockSize: rhythm.control,
      "& svg": { inlineSize: rhythm.icon, blockSize: rhythm.icon },
    }),
    brandTitle: arc(type.sm, type.strong, layout.flush, layout.nowrap, {
      letterSpacing: "-0.01em",
    }),
    slash: arc(fg.faint, { userSelect: "none" }),
    project: arc(layout.minZero, { maxInlineSize: "14rem", blockSize: rhythm.control }),
    projectLabel: arc(truncate),
    palette: arc(fg.muted, layout.between, bg.page, layout.minZero, {
      inlineSize: "var(--palette-size, clamp(12rem, 26vw, 26rem))",
      blockSize: rhythm.control,
      fontWeight: "var(--font-weight-normal)",
      // Narrowed to its icon, the words and the keys step aside; its name stays.
      "&[data-compact]": {
        inlineSize: rhythm.control,
        paddingInline: "0px",
        justifyContent: "center",
      },
      "&[data-compact] [data-slot=workbench-palette-words], &[data-compact] [data-slot=shortcut]": {
        display: "none",
      },
    }),
    paletteLabel: arc(layout.row, gap[1.5], layout.minZero, truncate),
    // The keys as words in the field's own quiet text: a keycap is a second
    // box inside the field's box.
    paletteKeys: arc(fg.faint, type.xs, type.numeric, layout.noShrink),
  },
  variants: {
    fill: {
      viewport: { root: arc({ height: "100dvh" }) },
      parent: { root: arc({ height: "100%" }) },
    },
  },
  defaults: { fill: "viewport" },
});

type Slots = ReturnType<typeof workbenchStyles>;

/** An activity bar button: a bar tall and wide, as a tab is, so the chrome keeps to three control heights. */
const ITEM = rhythm.bar;
/** From the bar's edge to a button, which is centred in it. */
const ITEM_INSET = `calc((${rhythm.header} - ${rhythm.bar}) / 2)`;

export const activityBarStyles = variants({
  slots: {
    root: arc(layout.noShrink, bg.sunken, {
      alignSelf: "stretch",
      alignItems: "center",
      justifyContent: "flex-start",
      boxSizing: "border-box",
      inlineSize: rhythm.header,
      paddingBlock: ITEM_INSET,
      gap: "0px",
    }),
    item: arc(fg.muted, {
      position: "relative",
      inlineSize: ITEM,
      blockSize: ITEM,
      "& svg:not([class*='size-'])": { width: "1rem", height: "1rem" },
      "&:hover": { color: "var(--foreground)", backgroundColor: "transparent" },
      '&[aria-pressed="true"]': { color: "var(--foreground)", backgroundColor: "transparent" },
      // The pressed view's mark, along the bar's edge on the side bar's side.
      '&[aria-pressed="true"]::before': {
        content: '""',
        position: "absolute",
        insetInlineStart: `calc(${ITEM_INSET} * -1)`,
        insetBlock: "6px",
        inlineSize: "2px",
        borderRadius: "9999px",
        backgroundColor: "var(--primary)",
      },
    }),
    // Inside the button's bottom corner: the bar is as narrow as its
    // buttons, and a count at the top corner ran past it under the side bar.
    badge: arc({
      "& > [data-slot=indicator-badge]": {
        insetBlockStart: "auto",
        insetBlockEnd: "0px",
        insetInlineStart: "auto",
        insetInlineEnd: "0px",
        translate: "none",
      },
    }),
    // Pinned to the bar's foot, as an editor's Manage gear is, its buttons drawn as the views' are.
    end: arc(layout.column, {
      alignItems: "center",
      gap: "0px",
      marginBlockStart: "auto",
      "& button": { inlineSize: ITEM, blockSize: ITEM, color: "var(--muted-foreground)" },
      "& button svg:not([class*='size-'])": { width: "1rem", height: "1rem" },
      "& button:hover": { color: "var(--foreground)", backgroundColor: "transparent" },
    }),
  },
});

type ActivitySlots = ReturnType<typeof activityBarStyles>;

export interface ActivityBarProps extends Customisable<ActivitySlots> {
  views: readonly Pick<WorkbenchView, "id" | "label" | "icon" | "keys" | "badge">[];
  /** The view shown in the side bar, pressed; `undefined` while the side bar is folded. */
  active?: string;
  onPress: (id: string) => void;
  /** At the bar's foot, under the views: a Settings gear, an account. */
  end?: Child;
  /** @default "Views" */
  "aria-label"?: string;
  id?: string;
}

/**
 * The column of view buttons at the reading start of a workbench: one Tab
 * stop, the arrows moving between its buttons, the shown view pressed and
 * marked along its edge. `Workbench` draws one for its `views`; this is for a
 * layout that places it elsewhere.
 *
 * ```tsx
 * <ActivityBar views={VIEWS} active={view()} onPress={pressView} />
 * ```
 */
export function ActivityBar(props: ActivityBarProps) {
  const messages = useArcMessages(WORDS);
  function cls(): ActivitySlots {
    return parts(activityBarStyles(), props.classes);
  }
  return (
    <Toolbar
      aria-label={props["aria-label"] ?? messages().views}
      orientation="vertical"
      class={arc(cls().root, props.class, props.className)}
    >
      <For each={props.views} keyed={(view: ActivityBarProps["views"][number]) => view.id}>
        {(view: () => ActivityBarProps["views"][number]) => (
          <Indicator count={view().badge ?? 0} size="sm" tone="info" label="" class={cls().badge}>
            <IconButton
              class={cls().item}
              slot="activity-bar-item"
              label={view().label}
              shortcut={view().keys === undefined ? undefined : keysText(view().keys ?? "")}
              tooltipSide="right"
              isPressed={props.active === view().id}
              onPress={() => props.onPress(view().id)}
            >
              {view().icon}
            </IconButton>
          </Indicator>
        )}
      </For>
      <Given part={props.end}>
        {(end) => (
          <div class={cls().end} data-slot="activity-bar-end">
            {end()}
          </div>
        )}
      </Given>
    </Toolbar>
  );
}

export interface WorkbenchProps extends Customisable<Slots> {
  /** The row along the top, when it is the app's own: a title, a toolbar, a menu. */
  bar?: Child;
  /** The row along the foot: a `StatusBar`. */
  status?: Child;
  /** The editor area: a `DocumentArea`, an editor, a `ResizablePanelGroup`. */
  children?: Child;
  /**
   * `viewport` is the whole screen's height, for an app that is the
   * workbench; `parent` is its container's, for one embedded in a page,
   * which then has to give it a height. @default "viewport"
   */
  fill?: WorkbenchFill;
  /**
   * The middle is the page's `<main>`. Off for a workbench inside a page
   * that has a main of its own. @default `fill` is `viewport`
   */
  landmark?: boolean;
  /** Names the middle region. */
  "aria-label"?: string;
  id?: string;
  /** The side bar's views, each a button of the activity bar. */
  views?: readonly WorkbenchView[];
  /** At the activity bar's foot, under the views: a Settings gear. Drawn while there are views. */
  activityEnd?: Child;
  /** The shown view. Left out, the workbench keeps its own. */
  view?: string;
  onViewChange?: (id: string) => void;
  /** The tabs of the panel under the editor area. */
  panels?: readonly WorkbenchPanel[];
  /** The shown panel. Left out, the workbench keeps its own. */
  panel?: string;
  onPanelChange?: (id: string) => void;
  /** Beside the editor area on its other side, opened with the handle's `toggleAside`: a preview. */
  aside?: WorkbenchAside;
  /** Remember the sizes, the shown view and panel, and which parts are folded, under this name. */
  storageKey?: string;
  /** Register the View commands with `useCommands`. @default true */
  commands?: boolean;
  /** Called once with what moves the layout from outside: a status bar item, an app's own command. */
  handle?: (handle: WorkbenchHandle) => void;
  /** The standard title bar's start: the product's mark and name. Ignored with `bar`. */
  brand?: WorkbenchBrand;
  /** The open project, after the brand, as a button that chooses another. Ignored with `bar`. */
  project?: WorkbenchProject;
  /**
   * A command palette on the page, bound to Mod+K and every command's keys,
   * with its trigger in the title bar. The trigger is left out with `bar`.
   */
  palette?: boolean | WorkbenchPalette;
  /** The title bar after the project and before the palette's trigger: a target, a mode. */
  barStart?: Child;
  /** The title bar's end: run, share, the theme. */
  barEnd?: Child;
}

/** Whether `element` can take focus now, and is still in `part`. */
function canFocus(element: Element | undefined, part: Element): element is HTMLElement {
  return (
    element instanceof HTMLElement &&
    element.isConnected &&
    part.contains(element) &&
    isFocusable(element)
  );
}

/**
 * The frame of an app that is one screen: an editor, a playground, a
 * dashboard of panels. A bar along the top, the status along the foot, and
 * the room between them filled by its children, which scroll inside
 * themselves rather than growing the page.
 *
 * ```tsx
 * <Workbench
 *   brand={{ mark: <Logo />, title: "Toy" }}
 *   palette
 *   storageKey="toy-playground"
 *   views={[{ id: "files", label: "Explorer", icon: <Files />, keys: "mod+shift+e", content: () => <FileExplorer fs={fs} /> }]}
 *   panels={[{ id: "output", label: "Output", content: () => <ConsoleLogView entries={log()} /> }]}
 *   status={<StatusBar language="Toy" />}
 * >
 *   <DocumentArea documents={docs} editors={EDITORS} aria-label="Open files" />
 * </Workbench>
 * ```
 *
 * A grid of three rows: the bar and the status as tall as they are, the
 * middle the rest, with no minimum, so an editor, a log or a scroll area in
 * it fills its part and scrolls there. The bar is a `<header>` and the status
 * a `<footer>`. `AppShell` is the other frame, for an app of pages beside a
 * navigation; this one has no navigation and never scrolls the page.
 *
 * With `views`, an activity bar and a side bar of views stand before the
 * editor area; with `panels`, a panel of tabs under it ends with maximise and
 * close; with `aside`, a part beside it opens and closes. Each part folds by
 * its handle (Enter on a focused handle, or a drag past its least size), and
 * the View commands (show each view and panel, Mod+B, Mod+J, F6 and Shift+F6)
 * join the command menu. F6 returns to where focus last was in a part, or to
 * its first control. `brand`, `project`, `palette`, `barStart` and `barEnd`
 * compose the standard title bar; `bar` replaces it.
 */
export function Workbench(props: WorkbenchProps) {
  const messages = useArcMessages(WORDS);
  function cls(): Slots {
    return parts(workbenchStyles({ fill: props.fill }), props.classes);
  }
  function landmark(): boolean {
    return props.landmark ?? (props.fill ?? "viewport") === "viewport";
  }
  const appBar = children(() => props.bar);
  const barStart = children(() => props.barStart);
  const barEnd = children(() => props.barEnd);
  const key = untrack(() => props.storageKey);
  function storedId(name: string) {
    return key === undefined
      ? createSignal<string | undefined>(undefined, { ownedWrite: true })
      : persisted<string | undefined>(`arc-workbench:${key}:${name}`, undefined);
  }
  function saveId(name: string): string | undefined {
    return key === undefined ? undefined : `arc-workbench:${key}:${name}`;
  }

  const [ownView, setOwnView] = storedId("view");
  const [ownPanel, setOwnPanel] = storedId("panel");
  const [asideShown, setAsideShown] =
    key === undefined
      ? createSignal<boolean>(false, { ownedWrite: true })
      : persisted<boolean>(`arc-workbench:${key}:aside`, false);

  function views(): readonly WorkbenchView[] {
    return props.views ?? [];
  }
  function panels(): readonly WorkbenchPanel[] {
    return props.panels ?? [];
  }
  function hasViews(): boolean {
    return views().length > 0;
  }
  function hasPanels(): boolean {
    return panels().length > 0;
  }
  function hasAside(): boolean {
    return props.aside !== undefined;
  }
  function activeView(): string | undefined {
    const id = props.view ?? ownView();
    return views().some((one) => one.id === id) ? id : views()[0]?.id;
  }
  function activePanel(): string | undefined {
    const id = props.panel ?? ownPanel();
    return panels().some((one) => one.id === id) ? id : panels()[0]?.id;
  }
  function panelOf(id: string): WorkbenchPanel | undefined {
    return panels().find((one) => one.id === id);
  }

  // The parts' sizes as percentages, read once the groups have settled their
  // first layout (a saved one included), then followed through every change.
  const [sideSize, setSideSize] = createSignal<number | undefined>(undefined, { ownedWrite: true });
  const [editorSize, setEditorSize] = createSignal<number | undefined>(undefined, {
    ownedWrite: true,
  });
  const [panelSize, setPanelSize] = createSignal<number | undefined>(undefined, {
    ownedWrite: true,
  });
  let side: ResizablePanelHandle | null = null;
  let editor: ResizablePanelHandle | null = null;
  let bottom: ResizablePanelHandle | null = null;
  let workbench: HTMLElement | undefined;
  onSettled(() => {
    if (side !== null) setSideSize(side.getSize().asPercentage);
    if (editor !== null) setEditorSize(editor.getSize().asPercentage);
    if (bottom !== null) setPanelSize(bottom.getSize().asPercentage);
  });
  if (key !== undefined && !isServer) {
    // The next visit's boot skeleton is drawn from what the page looked like
    // as it was left.
    function save(): void {
      if (workbench !== undefined && key !== undefined) saveBootRecord(key, workbench);
    }
    function hidden(): void {
      if (document.visibilityState === "hidden") save();
    }
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", hidden);
    onCleanup(() => {
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", hidden);
    });
  }

  function sideBarOpen(): boolean {
    return hasViews() && (sideSize() ?? 1) > 0;
  }
  function panelOpen(): boolean {
    return hasPanels() && (panelSize() ?? 1) > 0;
  }
  function panelMaximised(): boolean {
    return panelOpen() && (editorSize() ?? 1) === 0;
  }
  function asideOpen(): boolean {
    return hasAside() && asideShown();
  }

  // A view is mounted the first time it is shown, and kept from then on.
  const seen = new Set<string>();
  function wasShown(id: string): boolean {
    const shown = activeView();
    if (shown !== undefined) seen.add(shown);
    return seen.has(id);
  }

  function showView(id: string): void {
    if (props.view === undefined) setOwnView(id);
    props.onViewChange?.(id);
    if (side?.isCollapsed() === true) side.expand();
  }
  function pressView(id: string): void {
    if (side?.isCollapsed() !== true && activeView() === id) side?.collapse();
    else showView(id);
  }
  function toggleSideBar(): void {
    if (side?.isCollapsed() === true) side.expand();
    else side?.collapse();
  }
  function showPanel(id: string): void {
    if (props.panel === undefined) setOwnPanel(id);
    props.onPanelChange?.(id);
    if (bottom?.isCollapsed() === true) bottom.expand();
  }
  function togglePanel(): void {
    if (bottom?.isCollapsed() === true) bottom.expand();
    else bottom?.collapse();
  }
  function toggleMaximisedPanel(): void {
    if (editor?.isCollapsed() === true) {
      editor.expand();
      return;
    }
    if (bottom?.isCollapsed() === true) bottom.expand();
    editor?.collapse();
  }
  function toggleAside(open?: boolean): void {
    setAsideShown(open ?? !untrack(asideShown));
  }

  const elements: Record<"side" | "editor" | "aside" | "panel", HTMLElement | null> = {
    side: null,
    editor: null,
    aside: null,
    panel: null,
  };
  const last = new WeakMap<HTMLElement, HTMLElement>();
  let lastPart: HTMLElement | undefined;
  function remember(event: FocusEvent): void {
    const part = event.currentTarget as HTMLElement;
    if (event.target instanceof HTMLElement) {
      last.set(part, event.target);
      lastPart = part;
    }
  }
  // A pointer on the palette's trigger takes focus from the part being worked
  // in. Handing it back before the palette opens makes that part what the
  // palette returns to, rather than the trigger with a focus ring the pointer
  // never asked for.
  function openPalette(event: PressEvent): void {
    if (event.pointerType !== "keyboard" && event.pointerType !== "virtual") {
      const before = lastPart === undefined ? undefined : last.get(lastPart);
      if (lastPart !== undefined && canFocus(before, lastPart)) before.focus();
      else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    }
    openCommandMenu();
  }
  function shownParts(): HTMLElement[] {
    const order: [HTMLElement | null, boolean][] = [
      [elements.side, sideBarOpen()],
      [elements.editor, !panelMaximised()],
      [elements.aside, asideOpen()],
      [elements.panel, panelOpen()],
    ];
    return order.flatMap(([element, shown]) => (element !== null && shown ? [element] : []));
  }
  function focusPart(step: 1 | -1): void {
    const shown = shownParts();
    if (shown.length === 0) return;
    const at = shown.findIndex((part) => part.contains(document.activeElement));
    const next = shown[(at + step + shown.length) % shown.length];
    if (next === undefined) return;
    const before = last.get(next);
    if (canFocus(before, next)) {
      before.focus();
      return;
    }
    // A part of tabs is entered at its open tab's content, as an editor's text
    // is rather than its tab.
    const content = next.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])');
    function first(root: HTMLElement | null): HTMLElement | null {
      return root === null
        ? null
        : (focusableWalker(root, { tabbable: true }).nextNode() as HTMLElement | null);
    }
    (first(content) ?? first(next) ?? next).focus();
  }

  /**
   * Focus where it was in `root`, else its first field, else into its tree or
   * list, else its first stop: what an editor's Show Search or Show Problems
   * does, so the keys that show a part also put the reader in it.
   */
  function focusInto(root: HTMLElement, part: HTMLElement): void {
    const before = last.get(part);
    if (canFocus(before, root)) {
      before.focus();
      return;
    }
    const field = root.querySelector<HTMLElement>(
      'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), [contenteditable="true"]',
    );
    const list = root.querySelector<HTMLElement>(
      '[role="tree"], [role="treegrid"], [role="grid"], [role="listbox"]',
    );
    function first(within: HTMLElement): HTMLElement | null {
      return focusableWalker(within, { tabbable: true }).nextNode() as HTMLElement | null;
    }
    // A tree or grid is entered at its current item, or its first before it
    // has one; the controls inside an item are not the way in.
    const items = ':is([role="row"], [role="treeitem"], [role="option"], [role="gridcell"])';
    const item =
      list?.querySelector<HTMLElement>(`${items}[tabindex="0"]`) ??
      list?.querySelector<HTMLElement>(items) ??
      null;
    (field ?? item ?? first(root) ?? part).focus();
  }
  // After the frame that mounts and unfolds the part, which was inert folded.
  function revealView(id: string): void {
    showView(id);
    requestAnimationFrame(() => {
      const sidePart = elements.side;
      const view = sidePart?.querySelector<HTMLElement>(
        `[data-slot="workbench-view"][data-view="${CSS.escape(id)}"]`,
      );
      if (sidePart !== null && view !== null && view !== undefined) focusInto(view, sidePart);
    });
  }
  function revealPanel(id: string): void {
    showPanel(id);
    requestAnimationFrame(() => {
      const panel = elements.panel;
      const content = panel?.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])');
      if (panel !== null && content !== null && content !== undefined) focusInto(content, panel);
    });
  }

  props.handle?.({
    showView,
    pressView,
    toggleSideBar,
    showPanel,
    togglePanel,
    toggleMaximisedPanel,
    toggleAside,
    focusPart,
    sideBarOpen,
    panelOpen,
    panelMaximised,
    asideOpen,
  });

  if (untrack(() => props.commands) !== false) {
    useCommands(() => {
      const words = messages();
      const actions: CommandMenuAction[] = [
        ...views().map((one) => ({
          label: words.showPart(one.label),
          keys: one.keys,
          onSelect: () => revealView(one.id),
        })),
        ...panels().map((one) => ({
          label: words.showPart(one.label),
          keys: one.keys,
          onSelect: () => revealPanel(one.id),
        })),
      ];
      if (hasViews())
        actions.push({ label: words.toggleSideBar, keys: "mod+b", onSelect: toggleSideBar });
      if (hasPanels()) {
        actions.push(
          { label: words.togglePanel, keys: "mod+j", onSelect: togglePanel },
          {
            label: panelMaximised() ? words.restorePanel : words.maximisePanel,
            onSelect: toggleMaximisedPanel,
          },
        );
      }
      const aside = props.aside;
      if (aside !== undefined) {
        actions.push({ label: words.togglePart(aside.label), onSelect: () => toggleAside() });
      }
      actions.push(
        { label: words.focusNextPart, keys: "f6", onSelect: () => focusPart(1) },
        { label: words.focusPreviousPart, keys: "shift+f6", onSelect: () => focusPart(-1) },
      );
      return [{ heading: words.workbenchCommands, actions }];
    });
  }

  function palette(): WorkbenchPalette | undefined {
    const given = props.palette;
    if (given === undefined || given === false) return undefined;
    return given === true ? {} : given;
  }
  function standardBar(): boolean {
    return (
      appBar.isEmpty() &&
      (props.brand !== undefined ||
        props.project !== undefined ||
        palette() !== undefined ||
        !barStart.isEmpty() ||
        !barEnd.isEmpty())
    );
  }

  // The title bar's fit, measured: the palette's trigger narrows first, to
  // its icon, then the caller's items at the end and then at the start go
  // behind a More button. Nothing draws over anything else.
  const [fit, setFit] = createSignal<TitleBarFit>(WIDE, { ownedWrite: true });
  const [opened, setOpened] = createSignal<"start" | "end" | undefined>(undefined, {
    ownedWrite: true,
  });
  const bar: TitleBarParts = {};
  const natural = { start: 0, end: 0 };
  function measureBar(): void {
    const { header, start, end } = bar;
    if (header === undefined || start === undefined || end === undefined) return;
    const startGroup = start.parentElement;
    const endGroup = end.parentElement;
    if (startGroup === null || endGroup === null) return;
    const now = untrack(fit);
    if (!now.start) natural.start = start.scrollWidth;
    if (!now.end) natural.end = end.scrollWidth;
    const style = getComputedStyle(header);
    const room =
      header.clientWidth -
      (Number.parseFloat(style.paddingInlineStart) || 0) -
      (Number.parseFloat(style.paddingInlineEnd) || 0) -
      2 * (Number.parseFloat(style.columnGap) || 0);
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const gapWidth = Number.parseFloat(getComputedStyle(startGroup).columnGap) || 0;
    const button = 1.75 * rem;
    const wanted = Math.min(26 * rem, Math.max(12 * rem, 0.26 * window.innerWidth));
    const least = 10 * rem;
    // What an end holds besides its items and its More button: the brand, the
    // project. Each part is measured, since the group itself stretches to its
    // column, whose width it would report back as its need and never let go
    // of, and an end aligned to the end hides what overflows its start.
    function own(group: HTMLElement, items: HTMLElement): number {
      let width = 0;
      let counted = 0;
      for (const child of group.children) {
        if (child === items || child.getAttribute("data-slot") === "workbench-bar-more") continue;
        const part = child.getBoundingClientRect().width;
        if (part === 0) continue;
        width += part;
        counted += 1;
      }
      return width + Math.max(0, counted - 1) * gapWidth;
    }
    const startOwn = own(startGroup, start);
    const endOwn = own(endGroup, end);
    function need(base: number, collapsed: boolean, width: number): number {
      if (width === 0) return Math.ceil(base);
      return Math.ceil(base + (base > 0 ? gapWidth : 0) + (collapsed ? button : width));
    }
    const steps: readonly (readonly [boolean, boolean])[] = [
      [false, false],
      [false, true],
      [true, true],
    ];
    let chosen: TitleBarFit | undefined;
    for (const [collapseStart, collapseEnd] of steps) {
      const startNeed = need(startOwn, collapseStart, natural.start);
      const endNeed = need(endOwn, collapseEnd, natural.end);
      const left = room - startNeed - endNeed;
      if (left >= least || left >= button || collapseStart) {
        chosen = {
          start: collapseStart && natural.start > 0,
          end: collapseEnd && natural.end > 0,
          palette: left >= least ? Math.floor(Math.min(wanted, left)) : "icon",
          startNeed,
          endNeed,
        };
        break;
      }
    }
    if (chosen === undefined) return;
    if (
      chosen.start !== now.start ||
      chosen.end !== now.end ||
      chosen.palette !== now.palette ||
      chosen.startNeed !== now.startNeed ||
      chosen.endNeed !== now.endNeed
    ) {
      setFit(chosen);
    }
  }
  if (!isServer) {
    let observer: ResizeObserver | undefined;
    onSettled(() => {
      if (bar.header === undefined || typeof ResizeObserver === "undefined") return;
      observer = new ResizeObserver(() => measureBar());
      observer.observe(bar.header);
      if (bar.start !== undefined) observer.observe(bar.start);
      if (bar.end !== undefined) observer.observe(bar.end);
      measureBar();
    });
    function outside(event: PointerEvent): void {
      const which = untrack(opened);
      if (which === undefined) return;
      const target = event.target as Node | null;
      const items = which === "start" ? bar.start : bar.end;
      const group = items?.parentElement;
      // Overlays the items open live outside the workbench, and leave it open.
      if (
        target === null ||
        workbench?.contains(target) !== true ||
        group?.contains(target) === true
      ) {
        return;
      }
      setOpened(undefined);
    }
    function escape(event: KeyboardEvent): void {
      if (event.key !== "Escape" || untrack(opened) === undefined) return;
      const which = untrack(opened);
      setOpened(undefined);
      (which === "start" ? bar.start : bar.end)?.parentElement
        ?.querySelector<HTMLElement>("[data-slot=workbench-bar-more]")
        ?.focus();
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", measureBar);
    onCleanup(() => {
      observer?.disconnect();
      window.removeEventListener("resize", measureBar);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    });
  }

  function barItems(where: "start" | "end", items: ChildrenReturn) {
    const id = `${props.id ?? "workbench"}-${where}-items`;
    function collapsed(): boolean {
      return where === "start" ? fit().start : fit().end;
    }
    return (
      <>
        <Show when={collapsed()}>
          <IconButton
            label={messages().moreActions}
            size="xs"
            slot="workbench-bar-more"
            tooltipSide="bottom"
            aria-expanded={opened() === where}
            aria-controls={id}
            onPress={() => setOpened(opened() === where ? undefined : where)}
          >
            <Ellipsis />
          </IconButton>
        </Show>
        <div
          ref={(element: HTMLElement) => {
            bar[where] = element;
          }}
          id={id}
          class={cls().barItems}
          data-slot={`workbench-bar-${where}-items`}
          data-collapsed={collapsed() ? "" : undefined}
          data-open={collapsed() && opened() === where ? "" : undefined}
        >
          {items()}
        </div>
      </>
    );
  }

  function titleBar() {
    return (
      <>
        <div class={cls().barGroup} data-slot="workbench-bar-start">
          <Show when={props.brand}>
            {(brand: () => WorkbenchBrand) => (
              <div class={cls().brand} data-slot="workbench-brand">
                <Given part={brand().mark}>
                  {(mark) => (
                    <span
                      class={cls().brandMark}
                      data-slot="workbench-brand-mark"
                      aria-hidden="true"
                    >
                      {mark()}
                    </span>
                  )}
                </Given>
                <Show
                  when={landmark()}
                  fallback={<span class={cls().brandTitle}>{brand().title}</span>}
                >
                  <h1 class={cls().brandTitle} data-slot="workbench-brand-title">
                    {brand().title}
                  </h1>
                </Show>
              </div>
            )}
          </Show>
          <Show when={props.project}>
            {(project: () => WorkbenchProject) => (
              <>
                <Show when={props.brand !== undefined}>
                  <span class={cls().slash} aria-hidden="true">
                    /
                  </span>
                </Show>
                <Button
                  variant="ghost"
                  size="xs"
                  class={cls().project}
                  data-slot="workbench-project"
                  onPress={() => project().onPress()}
                >
                  <span class={cls().projectLabel}>{project().label}</span>
                  <ChevronDown aria-hidden="true" />
                </Button>
              </>
            )}
          </Show>
          {barItems("start", barStart)}
        </div>
        <Show when={palette() !== undefined} fallback={<span />}>
          <Button
            variant="outline"
            size="xs"
            class={cls().palette}
            data-slot="workbench-palette"
            data-compact={fit().palette === "icon" ? "" : undefined}
            aria-label={palette()?.placeholder ?? messages().commandPalette}
            onPress={openPalette}
          >
            <span class={cls().paletteLabel}>
              <Search aria-hidden="true" />
              <span data-slot="workbench-palette-words">
                {palette()?.placeholder ?? messages().commandPalette}
              </span>
            </span>
            <span class={cls().paletteKeys} data-slot="shortcut" aria-hidden="true">
              {keysText("mod+k")}
            </span>
          </Button>
        </Show>
        <div class={arc(cls().barGroup, cls().barEnd)} data-slot="workbench-bar-end">
          {barItems("end", barEnd)}
        </div>
      </>
    );
  }

  // The aside opens and closes beside the editor area without rebuilding it,
  // so the editors in it keep their state.
  function editorArea() {
    return (
      <ResizablePanelGroup orientation="horizontal" autoSaveId={saveId("aside")}>
        <ResizablePanel defaultSize={52} minSize={25}>
          <div
            ref={(element: HTMLElement) => {
              elements.editor = element;
            }}
            class={cls().part}
            data-slot="workbench-editor"
            tabIndex={-1}
            onFocusIn={remember}
          >
            {props.children}
          </div>
        </ResizablePanel>
        <Show when={asideOpen()}>
          <ResizableHandle class={cls().sash} />
          <ResizablePanel defaultSize={48} minSize={25}>
            <aside
              ref={(element: HTMLElement) => {
                elements.aside = element;
              }}
              class={cls().part}
              data-slot="workbench-aside"
              tabIndex={-1}
              aria-label={props.aside?.label}
              onFocusIn={remember}
            >
              {props.aside?.content()}
            </aside>
          </ResizablePanel>
        </Show>
      </ResizablePanelGroup>
    );
  }

  function panelArea() {
    return (
      <div
        ref={(element: HTMLElement) => {
          elements.panel = element;
        }}
        class={cls().part}
        data-slot="workbench-panel"
        tabIndex={-1}
        inert={panelOpen() ? undefined : true}
        onFocusIn={remember}
      >
        <ResponsiveTabs
          aria-label={messages().workbenchPanel}
          keepMounted
          fill
          classes={{ bar: cls().panelBar }}
          selectedKey={activePanel()}
          onSelectionChange={showPanel}
          items={panels().map((one) => ({ id: one.id, label: one.label, count: one.count }))}
          actions={
            <>
              {activePanel() === undefined ? undefined : panelOf(activePanel() ?? "")?.actions?.()}
              <IconButton
                label={panelMaximised() ? messages().restorePanel : messages().maximisePanel}
                size="xs"
                tooltipSide="bottom"
                onPress={toggleMaximisedPanel}
              >
                {panelMaximised() ? <Minimize2 /> : <Maximize2 />}
              </IconButton>
              <IconButton
                label={messages().hidePanel}
                shortcut={keysText("mod+j")}
                size="xs"
                tooltipSide="bottom"
                onPress={togglePanel}
              >
                <X />
              </IconButton>
            </>
          }
        >
          {(tab) => {
            // Built once per tab: a panel list made again with a new count
            // must not build the panel's content again, which would drop
            // what is typed in it and everything it holds.
            const id = tab.id;
            return untrack(() => panelOf(id)?.content());
          }}
        </ResponsiveTabs>
      </div>
    );
  }

  function centre() {
    return (
      <Show when={hasPanels()} fallback={editorArea()}>
        <ResizablePanelGroup orientation="vertical" autoSaveId={saveId("panel")}>
          <ResizablePanel
            defaultSize={62}
            minSize={20}
            collapsible
            panelRef={(handle: ResizablePanelHandle | null) => {
              editor = handle;
            }}
            onResize={(size) => setEditorSize(size.asPercentage)}
          >
            <div class={cls().part} inert={panelMaximised() ? true : undefined}>
              {editorArea()}
            </div>
          </ResizablePanel>
          <ResizableHandle class={cls().sash} />
          <ResizablePanel
            defaultSize={38}
            minSize={15}
            collapsible
            panelRef={(handle: ResizablePanelHandle | null) => {
              bottom = handle;
            }}
            onResize={(size) => setPanelSize(size.asPercentage)}
          >
            {panelArea()}
          </ResizablePanel>
        </ResizablePanelGroup>
      </Show>
    );
  }

  function sideBar() {
    return (
      <div
        ref={(element: HTMLElement) => {
          elements.side = element;
        }}
        class={arc(cls().part, cls().sideBar)}
        data-slot="workbench-side-bar"
        tabIndex={-1}
        role="complementary"
        aria-label={messages().sideBar}
        inert={sideBarOpen() ? undefined : true}
        onFocusIn={remember}
      >
        <For each={views()} keyed={(view: WorkbenchView) => view.id}>
          {(view: () => WorkbenchView) => (
            <div
              class={cls().view}
              data-slot="workbench-view"
              data-view={view().id}
              role="region"
              aria-label={view().label}
              hidden={activeView() !== view().id}
            >
              <Show when={wasShown(view().id)}>{untrack(() => view().content())}</Show>
            </div>
          )}
        </For>
      </div>
    );
  }

  function layoutParts() {
    return (
      <div class={cls().frame} data-slot="workbench-frame">
        <Show when={hasViews()}>
          <ActivityBar
            views={views()}
            active={sideBarOpen() ? activeView() : undefined}
            onPress={pressView}
            end={props.activityEnd}
          />
        </Show>
        <ResizablePanelGroup
          orientation="horizontal"
          autoSaveId={saveId("side")}
          class={cls().parts}
        >
          <Show when={hasViews()}>
            <ResizablePanel
              defaultSize={20}
              minSize="12rem"
              collapsible
              panelRef={(handle: ResizablePanelHandle | null) => {
                side = handle;
              }}
              onResize={(size) => setSideSize(size.asPercentage)}
            >
              {sideBar()}
            </ResizablePanel>
            <ResizableHandle class={cls().sash} />
          </Show>
          <ResizablePanel defaultSize={80}>{centre()}</ResizablePanel>
        </ResizablePanelGroup>
      </div>
    );
  }

  // Whether there are parts at all, not which: reading the lists here would
  // build the layout, and every editor and panel in it, again on each change.
  const parted = createMemo(() => hasViews() || hasPanels() || hasAside());
  function middle(): Child {
    return parted() ? layoutParts() : props.children;
  }

  return (
    <div
      ref={(element: HTMLElement) => {
        workbench = element;
      }}
      class={arc(cls().root, props.class, props.className)}
      id={props.id}
      data-slot="workbench"
      data-fill={props.fill ?? "viewport"}
    >
      <Show when={!appBar.isEmpty() || standardBar()}>
        <header
          ref={(element: HTMLElement) => {
            bar.header = element;
          }}
          class={arc(cls().bar, appBar.isEmpty() ? cls().titleBar : undefined)}
          data-slot="workbench-bar"
          style={
            appBar.isEmpty()
              ? {
                  "--bar-start": `${String(fit().startNeed)}px`,
                  "--bar-end": `${String(fit().endNeed)}px`,
                  ...(typeof fit().palette === "number"
                    ? { "--palette-size": `${String(fit().palette)}px` }
                    : {}),
                }
              : undefined
          }
        >
          <Show when={appBar.isEmpty()} fallback={appBar()}>
            {titleBar()}
          </Show>
        </header>
      </Show>
      <Show
        when={landmark()}
        fallback={
          <div
            class={cls().main}
            data-slot="workbench-main"
            role={props["aria-label"] === undefined ? undefined : "region"}
            aria-label={props["aria-label"]}
          >
            {middle()}
          </div>
        }
      >
        <main class={cls().main} data-slot="workbench-main" aria-label={props["aria-label"]}>
          {middle()}
        </main>
      </Show>
      <Given part={props.status}>
        {(status) => (
          <footer class={cls().status} data-slot="workbench-status">
            {status()}
          </footer>
        )}
      </Given>
      <Show when={palette()}>
        {(given: () => WorkbenchPalette) => (
          <CommandMenu bindKeys placeholder={given().placeholder} />
        )}
      </Show>
    </div>
  );
}

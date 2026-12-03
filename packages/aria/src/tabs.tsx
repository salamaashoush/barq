/**
 * Tabs: one list of choices, one panel showing what was chosen.
 *
 * The tab list is ONE Tab stop. Inside it the arrow keys move between tabs and
 * Tab leaves for the panel, which is the whole reason the pattern exists: a
 * dozen tabs must not be a dozen stops between the user and the content.
 *
 * Two decisions have visible consequences and no obvious default:
 *
 * - **Automatic or manual activation.** Automatic selects as focus moves,
 *   which is right when switching is instant. Manual waits for Enter or
 *   Space, and is right when a tab loads something: arrowing through five tabs
 *   under automatic activation starts five loads the user did not ask for.
 * - **Whether the panel is a Tab stop.** It is one only when it holds nothing
 *   focusable. With a form inside, Tab should reach the first field; with
 *   prose inside, Tab has to reach the panel or a keyboard user cannot scroll
 *   it.
 *
 * `aria-controls` on the tab and `aria-labelledby` on the panel are the same
 * relationship stated from both ends, and assistive technology uses both.
 */

import {
  cells,
  type Accessor,
  type Child,
  createEffect,
  createMemo,
  For,
  createContext,
  getContext,
  getOwner,
  type Incoming,
  install,
  Show,
  createSignal,
  untrack,
} from "@barqjs/core";
import { isServer } from "@barqjs/web";
import { ref as makeRef, mergeRefs, type RefTarget } from "@barqjs/primitives/refs";
import type { Collection, ItemAccessors, Key, Node } from "./collections.ts";
import {
  buildCollection,
  singleSelectListState,
  type SingleSelectListState,
} from "./collections.ts";
import { focusableWalker } from "./focus.ts";
import { focusRing } from "./focus.ts";
import { presence } from "./presence.ts";
import { SelectionIndicatorProvider } from "./selection-indicator.tsx";
import { SharedElementTransition } from "./shared-element-transition.tsx";
import { hover } from "./interactions/hover.ts";
import { router } from "./interactions/open-link.ts";
import type { ElementRef } from "./interactions/press.ts";
import { provideDirection, useDirection, useLocale, type ReadingDirection } from "./i18n.ts";
import {
  selectableCollection,
  selectableItem,
  type Direction,
  type KeyboardDelegate,
  type Orientation,
} from "./selection.ts";
import {
  access,
  callback,
  controllable,
  type DOMProps,
  filterDOMProps,
  fromProps,
  id,
  type MaybeAccessor,
  mergeProps,
  type StyleProps,
  styleProps,
} from "./utils.ts";

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

export interface TabListStateOptions<T> extends ItemAccessors<T> {
  items?: MaybeAccessor<Iterable<T> | undefined>;
  selectedKey?: MaybeAccessor<Key | null | undefined>;
  defaultSelectedKey?: MaybeAccessor<Key | null | undefined>;
  disabledKeys?: MaybeAccessor<Iterable<Key> | undefined>;
  /** The whole tab list is unavailable, but still shows what is selected. */
  isDisabled?: MaybeAccessor<boolean | undefined>;
  onSelectionChange?: (key: Key) => void;
}

export interface TabListState<T> extends SingleSelectListState<T> {
  isDisabled: Accessor<boolean>;
}

/**
 * A tab list always has a selection.
 *
 * "Nothing selected" is not a state a tabbed interface can be in: the panel
 * would be empty and no tab would be in the Tab order. So the first enabled
 * tab is selected when nothing else is, including after the selected tab is
 * removed.
 */
export function tabListState<T>(options: TabListStateOptions<T>): TabListState<T> {
  function firstEnabled(collection: Collection<T>, disabled: Set<Key>): Key | null {
    let key = collection.getFirstKey();
    const last = collection.getLastKey();
    while (
      key !== null &&
      (disabled.has(key) || collection.getItem(key)?.props?.isDisabled === true) &&
      key !== last
    ) {
      key = collection.getKeyAfter(key);
    }
    // Every tab disabled: the first reads better than the last.
    if (
      key !== null &&
      (disabled.has(key) || collection.getItem(key)?.props?.isDisabled === true)
    ) {
      return collection.getFirstKey();
    }
    return key;
  }

  // Worked out BEFORE the state exists, not repaired afterwards: a default is
  // not a choice, and putting it in through the setter would report a
  // selection change the user never made.
  const state = singleSelectListState<T>({
    ...options,
    defaultSelectedKey: (): Key | null => {
      const declared = access(options.defaultSelectedKey);
      if (declared !== undefined && declared !== null) return declared;
      const collection = buildCollection(access(options.items) ?? [], options);
      return firstEnabled(collection, new Set(access(options.disabledKeys) ?? []));
    },
    onSelectionChange: (key) => {
      if (key !== null) options.onSelectionChange?.(key);
    },
  });

  if (!isServer) {
    // The selected tab going away IS a change, so this one reports.
    createEffect(
      () =>
        [
          state.collection(),
          state.selectedKey(),
          access(options.selectedKey),
          state.disabledKeys(),
        ] as const,
      ([collection, selected, controlled, disabledKeys]) => {
        if (controlled !== undefined && controlled !== null) return;
        if (selected !== null && collection.getItem(selected) !== null) return;

        const next = firstEnabled(collection, disabledKeys);
        if (next !== null) state.setSelectedKey(next);
      },
    );

    // The roving tabindex starts on the selected tab, so tabbing in reaches
    // what is showing rather than the first tab in the list.
    createEffect(
      () => {
        const manager = state.selectionManager();
        return [manager, state.selectedKey(), manager.isFocused, manager.focusedKey] as const;
      },
      ([manager, selected, isFocused, focusedKey]) => {
        if (selected === null || isFocused) return;
        if (focusedKey === selected) return;
        manager.setFocusedKey(selected);
      },
    );
  }

  return { ...state, isDisabled: () => access(options.isDisabled) === true };
}

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------

export interface TabsKeyboardDelegateOptions {
  collection: Accessor<Collection<unknown>>;
  disabledKeys?: Accessor<Set<Key>>;
  orientation?: MaybeAccessor<Orientation | undefined>;
  direction?: MaybeAccessor<Direction | undefined>;
}

/**
 * Navigation within a tab list: along the list, and wrapping.
 *
 * Left and right follow the WRITING direction whatever the orientation, so an
 * RTL user's Left moves to the next tab; up and down follow the list and are
 * never flipped. A vertical list answers nothing for left and right, and a
 * horizontal one nothing for up and down, so the arrows that mean nothing here
 * keep bubbling to whatever they do mean something to.
 */
export class TabsKeyboardDelegate implements KeyboardDelegate {
  #options: TabsKeyboardDelegateOptions;

  constructor(options: TabsKeyboardDelegateOptions) {
    this.#options = options;
  }

  get #collection(): Collection<unknown> {
    return this.#options.collection();
  }

  get #horizontal(): boolean {
    return (access(this.#options.orientation) ?? "horizontal") === "horizontal";
  }

  get #flipped(): boolean {
    return (access(this.#options.direction) ?? "ltr") === "rtl";
  }

  #isDisabled(key: Key): boolean {
    if (this.#options.disabledKeys?.().has(key) === true) return true;
    return this.#collection.getItem(key)?.props?.isDisabled === true;
  }

  getKeyLeftOf(key: Key): Key | null {
    return this.#flipped ? this.getKeyAfter(key) : this.getKeyBefore(key);
  }

  getKeyRightOf(key: Key): Key | null {
    return this.#flipped ? this.getKeyBefore(key) : this.getKeyAfter(key);
  }

  getKeyAbove(key: Key): Key | null {
    return this.#horizontal ? null : this.getKeyBefore(key);
  }

  getKeyBelow(key: Key): Key | null {
    return this.#horizontal ? null : this.getKeyAfter(key);
  }

  getFirstKey(): Key | null {
    const key = this.#collection.getFirstKey();
    if (key !== null && this.#isDisabled(key)) return this.getKeyAfter(key);
    return key;
  }

  getLastKey(): Key | null {
    const key = this.#collection.getLastKey();
    if (key !== null && this.#isDisabled(key)) return this.getKeyBefore(key);
    return key;
  }

  getKeyAfter(from: Key): Key | null {
    let key: Key | null = from;
    do {
      key = this.#collection.getKeyAfter(key);
      if (key === null) key = this.#collection.getFirstKey();
    } while (key !== null && this.#isDisabled(key) && key !== from);
    return key;
  }

  getKeyBefore(from: Key): Key | null {
    let key: Key | null = from;
    do {
      key = this.#collection.getKeyBefore(key);
      if (key === null) key = this.#collection.getLastKey();
    } while (key !== null && this.#isDisabled(key) && key !== from);
    return key;
  }
}

// ---------------------------------------------------------------------------
// Ids
// ---------------------------------------------------------------------------

/**
 * The ids a tab and its panel point at each other with.
 *
 * Derived from the key rather than generated per element, because each end
 * names the other before the other exists.
 */
function partId(base: string, key: Key | null, part: "tab" | "tabpanel"): string {
  return `${base}-${part}-${key === null ? "none" : String(key)}`;
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

export interface TabListOptions {
  ref: ElementRef;
  /** @default "horizontal" */
  orientation?: MaybeAccessor<Orientation | undefined>;
  /** Select as focus moves, or wait for Enter. @default "automatic" */
  keyboardActivation?: MaybeAccessor<"automatic" | "manual" | undefined>;
  "aria-label"?: MaybeAccessor<string | undefined>;
  "aria-labelledby"?: MaybeAccessor<string | undefined>;
}

export interface TabListResult {
  tabListProps: DOMProps;
  /** The base every tab and panel id in this group is derived from. */
  baseId: Accessor<string>;
}

export function tabList(options: TabListOptions, state: TabListState<unknown>): TabListResult {
  const locale = useLocale();
  const baseId = id();

  const delegate = new TabsKeyboardDelegate({
    collection: state.collection,
    disabledKeys: state.disabledKeys,
    orientation: options.orientation,
    direction: () => locale().direction,
  });

  const { collectionProps } = selectableCollection({
    ref: options.ref,
    selectionManager: state.selectionManager,
    keyboardDelegate: delegate,
    selectOnFocus: () => (access(options.keyboardActivation) ?? "automatic") === "automatic",
    disallowEmptySelection: true,
    scrollRef: options.ref,
    linkBehavior: "selection",
  });

  return {
    baseId,
    tabListProps: mergeProps(filterDOMProps(options, { labelable: true }), collectionProps, {
      role: "tablist",
      "aria-orientation": () => access(options.orientation) ?? "horizontal",
      // The tabs carry the roving tabindex; the list itself is never the stop.
      tabIndex: () => undefined,
    }),
  };
}

export interface TabOptions {
  key: Key;
  ref: ElementRef;
  baseId: MaybeAccessor<string>;
  isDisabled?: MaybeAccessor<boolean | undefined>;
  /** @default false, unless the tab is a link */
  shouldSelectOnPressUp?: MaybeAccessor<boolean | undefined>;
  "aria-label"?: MaybeAccessor<string | undefined>;
}

export interface TabResult {
  tabProps: DOMProps;
  isSelected: Accessor<boolean>;
  isDisabled: Accessor<boolean>;
  isPressed: Accessor<boolean>;
  isFocused: Accessor<boolean>;
}

export function tab(options: TabOptions, state: TabListState<unknown>): TabResult {
  function node(): Node<unknown> | null {
    return state.collection().getItem(options.key);
  }

  function isDisabled(): boolean {
    return (
      access(options.isDisabled) === true ||
      state.isDisabled() ||
      state.selectionManager().isDisabled(options.key)
    );
  }

  const item = selectableItem({
    key: options.key,
    ref: options.ref,
    id: () => partId(access(options.baseId), options.key, "tab"),
    selectionManager: state.selectionManager,
    isDisabled,
    // A tab that is a link navigates, and a browser navigates on release: a
    // press that began here and ended elsewhere is not a navigation.
    shouldSelectOnPressUp: () =>
      access(options.shouldSelectOnPressUp) ?? node()?.props?.href !== undefined,
    linkBehavior: "selection",
  });

  function isSelected(): boolean {
    return state.selectedKey() === options.key;
  }

  return {
    isSelected,
    isDisabled,
    isPressed: item.isPressed,
    isFocused: item.isFocused,
    tabProps: mergeProps(item.itemProps, {
      role: "tab",
      "aria-selected": isSelected,
      "aria-disabled": () => isDisabled() || undefined,
      // Only the SELECTED tab controls a panel: the others control nothing
      // that is on the page, and pointing at an absent element is worse than
      // pointing at nothing.
      "aria-controls": () =>
        isSelected() ? partId(access(options.baseId), options.key, "tabpanel") : undefined,
      "aria-label": () => access(options["aria-label"]) ?? node()?.["aria-label"],
      // `disabled` would take the tab out of the Tab order and out of the
      // arrow-key walk, and a disabled tab still has to be reachable to be
      // announced as disabled.
      disabled: () => undefined,
    }),
  };
}

export interface TabPanelOptions {
  ref: ElementRef;
  baseId: MaybeAccessor<string>;
  /** Which tab's panel this is. @default the selected one */
  key?: MaybeAccessor<Key | null | undefined>;
  "aria-label"?: MaybeAccessor<string | undefined>;
  "aria-describedby"?: MaybeAccessor<string | undefined>;
}

export interface TabPanelResult {
  tabPanelProps: DOMProps;
}

export function tabPanel(options: TabPanelOptions, state: TabListState<unknown>): TabPanelResult {
  function key(): Key | null {
    return access(options.key) ?? state.selectedKey();
  }
  const focusable = hasTabbableChild(options.ref, key);

  return {
    tabPanelProps: mergeProps(filterDOMProps(options, { labelable: true }), {
      role: "tabpanel",
      id: () => partId(access(options.baseId), key(), "tabpanel"),
      "aria-labelledby": () =>
        access(options["aria-label"]) === undefined
          ? partId(access(options.baseId), key(), "tab")
          : undefined,
      "aria-describedby": () => access(options["aria-describedby"]),
      // A panel with something focusable inside is not a stop of its own: Tab
      // from the tab list should reach the first field, not the container
      // around it. A panel of prose has nothing else to receive focus, and a
      // keyboard user needs somewhere to stand to scroll it.
      tabIndex: () => (focusable() ? undefined : 0),
    }),
  };
}

/**
 * Whether the element holds anything the browser would stop at.
 *
 * Answered after the children exist and again whenever they are replaced,
 * because the answer is about the content and the content is what changes.
 */
function hasTabbableChild(ref: ElementRef, key: () => Key | null): Accessor<boolean> {
  const [found, setFound] = createSignal(false);
  if (isServer) return found;

  createEffect(
    // Read, so swapping the panel's contents re-asks.
    () => [key(), access(ref) as Element | null] as const,
    ([, element]) => {
      if (element === null) {
        setFound(false);
        return;
      }
      setFound(focusableWalker(element, { tabbable: true }).nextNode() !== null);
    },
  );

  return found;
}

// ---------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------

interface TabsContextValue {
  state: TabListState<unknown>;
  baseId: Accessor<string>;
  orientation: Accessor<Orientation>;
  keyboardActivation: Accessor<"automatic" | "manual">;
}

const TabsContext = createContext<TabsContextValue | null>(null);
const TabNodeContext = createContext<Node<unknown> | null>(null);

export function useTabs(): TabsContextValue {
  const value = getContext(TabsContext);
  if (value === null || value === undefined) {
    throw new Error("This must be rendered inside a Tabs.");
  }
  return value;
}

/** The collection node the enclosing tab is for. */
export function useTabNode(): Node<unknown> {
  const node = getContext(TabNodeContext);
  if (node === null || node === undefined) {
    throw new Error("A Tab must be rendered inside a TabList's item callback.");
  }
  return node;
}

export interface TabsComponentProps<T> extends StyleProps, ItemAccessors<T> {
  /** The tabs, in order. */
  items: Iterable<T>;
  children?: Child;
  selectedKey?: Key;
  defaultSelectedKey?: Key;
  disabledKeys?: Iterable<Key>;
  isDisabled?: boolean;
  /** @default "horizontal" */
  orientation?: Orientation;
  /** @default "automatic" */
  keyboardActivation?: "automatic" | "manual";
  onSelectionChange?: (key: Key) => void;
}

/**
 * ```tsx
 * <Tabs items={sections()} onSelectionChange={(key) => open.set(key)}>
 *   <TabList aria-label="Sections">{(s) => <Tab>{s.name}</Tab>}</TabList>
 *   <TabPanel>{(s) => <p>{s.body}</p>}</TabPanel>
 * </Tabs>
 * ```
 *
 * One `<TabPanel>`, not one per tab: only the selected panel is ever on the
 * page, so the element is the same element throughout and its id and its
 * labelling follow the selection.
 */
export function Tabs<T>(props: TabsComponentProps<T>) {
  // Tabs of items inside written-out ones (an editor's tabs in a view that a
  // side bar's tabs switch) are their own: the outer root's context stops here.
  const scope = getOwner();
  if (scope !== null) install(scope, ValueTabsContext, () => null);
  const options = fromProps(cells(props) as unknown as Incoming<Record<string, unknown>>);
  const state = tabListState<T>({
    ...(options as TabListStateOptions<T>),
    onSelectionChange: (key) => props.onSelectionChange?.(key),
  });

  declareDirection(cells(props).dir);

  const baseId = id();
  const owner = getOwner();
  if (owner !== null) {
    const value: TabsContextValue = {
      state: state,
      baseId,
      orientation: () => props.orientation ?? "horizontal",
      keyboardActivation: () => props.keyboardActivation ?? "automatic",
    };
    install(owner, TabsContext, () => value);
  }

  const elementProps = mergeProps(
    filterDOMProps(fromProps(cells(props)), { global: true }),
    styleProps(cells(props)),
    {
      "data-orientation": () => props.orientation ?? "horizontal",
      "data-testid": () => props["data-testid"],
    },
  );

  return <div {...elementProps}>{props.children}</div>;
}

export interface TabListComponentProps<T> extends StyleProps {
  /** How one tab renders. Return a `<Tab>`. */
  children: (item: T) => Child;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  ref?: RefTarget<HTMLDivElement>;
}

export function TabList<T>(props: TabListComponentProps<T>) {
  const domRef = makeRef<HTMLDivElement>();
  const tabs = useTabs();

  const { tabListProps } = tabList(
    {
      ref: domRef,
      orientation: tabs.orientation,
      keyboardActivation: tabs.keyboardActivation,
      "aria-label": () => props["aria-label"],
      "aria-labelledby": () => props["aria-labelledby"],
    },
    tabs.state,
  );

  const elementProps = mergeProps(
    tabListProps,
    filterDOMProps(fromProps(cells(props)), { global: true }),
    styleProps(cells(props)),
    {
      "data-orientation": tabs.orientation,
      "data-testid": () => props["data-testid"],
    },
  );

  const render = props.children;

  return (
    <div {...elementProps} ref={mergeRefs(domRef.set, props.ref)}>
      <SharedElementTransition>
        <For each={() => [...tabs.state.collection()]}>
          {(node: Node<unknown>) => {
            const rowOwner = getOwner();
            if (rowOwner !== null) install(rowOwner, TabNodeContext, () => node);
            return render(node.value as T);
          }}
        </For>
      </SharedElementTransition>
    </div>
  );
}

export interface TabComponentProps extends StyleProps {
  children?: Child;
  "aria-label"?: string;
  ref?: RefTarget<HTMLButtonElement>;
}

/**
 * One tab. Its key and disabled state come from the collection node the
 * enclosing {@link TabList} is rendering.
 */
export function Tab(props: TabComponentProps) {
  const domRef = makeRef<HTMLElement>();
  const tabs = useTabs();
  const node = useTabNode();

  const { tabProps, isSelected, isDisabled, isPressed, isFocused } = tab(
    {
      key: node.key,
      ref: domRef,
      baseId: tabs.baseId,
      "aria-label": () => props["aria-label"],
      isDisabled: () => node.props?.isDisabled === true,
    },
    tabs.state,
  );

  const { hoverProps, isHovered } = hover({ isDisabled });
  const { focusProps, isFocusVisible } = focusRing();

  const elementProps = mergeProps(
    tabProps,
    hoverProps,
    focusProps,
    filterDOMProps(fromProps(cells(props)), { global: true }),
    styleProps(cells(props)),
    {
      type: "button",
      "data-selected": isSelected,
      "data-focused": isFocused,
      "data-focus-visible": isFocusVisible,
      "data-pressed": isPressed,
      "data-hovered": isHovered,
      "data-disabled": isDisabled,
      "data-state": () => (isSelected() ? "active" : "inactive"),
      "data-orientation": tabs.orientation,
      "data-testid": () => props["data-testid"],
    },
  );

  // A tab with an href is a real link, so a middle click and "copy link
  // address" mean what they mean anywhere else. Choosing it still selects it,
  // and the router follows it with the modifiers the press carried.
  const href = node.props?.href;
  if (typeof href === "string") {
    const toHref = router().href;
    const linkProps = mergeProps(elementProps, {
      type: undefined,
      href: () => (isDisabled() ? undefined : toHref(href)),
      target: node.props?.target,
      rel: node.props?.rel,
      download: node.props?.download,
    });
    return (
      <a {...linkProps} ref={mergeRefs(domRef.set, props.ref as RefTarget<HTMLElement>)}>
        <SelectionIndicatorProvider isSelected={isSelected()}>
          {props.children}
        </SelectionIndicatorProvider>
      </a>
    );
  }

  return (
    <button {...elementProps} ref={mergeRefs(domRef.set, props.ref)}>
      <SelectionIndicatorProvider isSelected={isSelected()}>
        {props.children}
      </SelectionIndicatorProvider>
    </button>
  );
}

export interface TabPanelComponentProps<T> extends StyleProps {
  /** What the selected tab shows. Given the selected item. */
  children: ((item: T) => Child) | Child;
  "aria-label"?: string;
  /**
   * Keep every tab's panel in the document, the unselected ones `hidden` and
   * `inert`, so their state survives switching away and back.
   */
  shouldForceMount?: boolean;
  ref?: RefTarget<HTMLDivElement>;
}

/**
 * A panel per tab, of which the selected one is shown.
 *
 * Each tab's panel is its own element, so a panel that is leaving can stay in
 * the document, marked `data-exiting`, for as long as its exit animation runs
 * while the new one comes in marked `data-entering`. With no animation the
 * old panel is gone in the same tick and there is only ever one.
 */
export function TabPanel<T>(props: TabPanelComponentProps<T>) {
  const tabs = useTabs();
  return (
    <For each={[...tabs.state.collection()]} keyed={(node: Node<unknown>) => node.key}>
      {(node: Accessor<Node<unknown>>) => <OnePanel node={node} of={cells(props)} />}
    </For>
  );
}

interface MaybeAnimatable {
  getAnimations?: () => Animation[];
}

/** Wait out the enter animations a stylesheet started on `element`. */
function afterEnterAnimations(element: Element, done: () => void): () => void {
  let cancelled = false;
  const frame = requestAnimationFrame(() => {
    const source = element as Element & MaybeAnimatable;
    const running = typeof source.getAnimations === "function" ? source.getAnimations() : [];
    let left = running.length;
    if (left === 0) {
      if (!cancelled) done();
      return;
    }
    // Finished or cancelled, each one counts once.
    function settle(): void {
      left--;
      if (left === 0 && !cancelled) done();
    }
    for (const animation of running) {
      animation.addEventListener("finish", settle, { once: true });
      animation.addEventListener("cancel", settle, { once: true });
    }
  });
  return () => {
    cancelled = true;
    cancelAnimationFrame(frame);
  };
}

function shallowEqualPanelItem(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) return false;
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA);
  const keysB = Object.keys(objB);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (!Object.prototype.hasOwnProperty.call(objB, k) || !Object.is(objA[k], objB[k]))
      return false;
  }
  return true;
}

interface OnePanelSlot<T> {
  node: Accessor<Node<unknown>>;
  of: Incoming<TabPanelComponentProps<T>>;
}

function OnePanel<T>(panel: OnePanelSlot<T>) {
  const props = panel.of;
  const key = untrack(() => panel.node().key);
  const panelValue = createMemo(() => panel.node().value as T, {
    equals: shallowEqualPanelItem,
  });
  const domRef = makeRef<HTMLDivElement>();
  const tabs = useTabs();

  function isSelected(): boolean {
    return tabs.state.selectedKey() === key;
  }
  function isMounted(): boolean {
    return isSelected() || props.shouldForceMount?.() === true;
  }
  const gate = presence({ isOpen: isSelected, ref: domRef });
  const [isEntering, setEntering] = createSignal(false);

  if (!isServer) {
    createEffect(
      () => [isSelected(), domRef()] as const,
      ([selected, element]) => {
        if (!selected || element === null) return undefined;
        setEntering(true);
        return afterEnterAnimations(element, () => setEntering(false));
      },
    );
  }

  const { tabPanelProps } = tabPanel(
    {
      ref: domRef,
      baseId: tabs.baseId,
      key,
      "aria-label": () => props["aria-label"]?.(),
    },
    tabs.state,
  );
  const { focusProps, isFocused, isFocusVisible } = focusRing();

  const elementProps = mergeProps(
    tabPanelProps,
    focusProps,
    filterDOMProps(fromProps(props), { global: true }),
    styleProps(props),
    {
      // Kept for its state but not shown, and nothing in it reachable.
      hidden: () => !isSelected() && !gate.isExiting(),
      inert: () => !isSelected(),
      "data-inert": () => (isSelected() ? undefined : "true"),
      "data-state": () => (isSelected() ? "active" : "inactive"),
      "data-orientation": tabs.orientation,
      "data-focused": isFocused,
      "data-focus-visible": isFocusVisible,
      "data-entering": isEntering,
      "data-exiting": gate.isExiting,
      "data-testid": () => props["data-testid"]?.(),
    },
  );

  // Either a render function, which `callback` hands back as it is, or the
  // content itself, which it reads out of its Cell.
  function renderPanel(item: T | undefined): Child {
    const content = callback(
      props.children as unknown as MaybeAccessor<((item: T | undefined) => Child) | undefined>,
    ) as unknown;
    return typeof content === "function"
      ? (content as (item: T | undefined) => Child)(item)
      : (content as Child);
  }

  return (
    <Show when={isMounted() || gate.isPresent()}>
      <div {...elementProps} ref={mergeRefs(domRef.set, props.ref?.())}>
        {renderPanel(panelValue())}
      </div>
    </Show>
  );
}

// ---------------------------------------------------------------------------
// Tabs that name themselves
// ---------------------------------------------------------------------------

interface ValueTabsContextValue {
  value: Accessor<string | null>;
  select: (value: string) => void;
  /** Called by each enabled tab as it is built; the first one stands in for a missing choice. */
  adopt: (value: string) => void;
  baseId: Accessor<string>;
  orientation: Accessor<Orientation>;
  activationMode: Accessor<"automatic" | "manual">;
  isDisabled: Accessor<boolean>;
}

const ValueTabsContext = createContext<ValueTabsContextValue | null>(null);

/** The enclosing {@link ValueTabs}, or `null` outside one. */
export function useValueTabs(): ValueTabsContextValue | null {
  return getContext(ValueTabsContext) ?? null;
}

function requireValueTabs(): ValueTabsContextValue {
  const value = useValueTabs();
  if (value === null) throw new Error("This must be rendered inside a ValueTabs.");
  return value;
}

/**
 * `dir` on the root is a declaration as well as an attribute.
 *
 * The attribute alone lays the text out and leaves the arrow keys following
 * whatever direction the page has, so a mirrored tab list would walk backwards.
 * `"auto"` is the browser's to resolve and says nothing here.
 */
function declareDirection(dir: Accessor<"ltr" | "rtl" | "auto" | undefined> | undefined): void {
  if (dir === undefined) return;
  const inherited = useDirection();
  provideDirection((): ReadingDirection => {
    const declared = dir();
    return declared === "ltr" || declared === "rtl" ? declared : inherited();
  });
}

/** An id is one token, and a value is whatever the caller wrote. */
function valuePartId(base: string, value: string, part: "tab" | "tabpanel"): string {
  return partId(base, value.replace(/\s+/g, "_"), part);
}

export interface ValueTabsComponentProps extends StyleProps {
  children?: Child;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** @default "horizontal" */
  orientation?: Orientation;
  /** Select as focus moves, or wait for Enter. @default "automatic" */
  activationMode?: "automatic" | "manual";
  isDisabled?: boolean;
}

/**
 * Tabs written out as markup, each trigger and panel naming its `value`.
 *
 * ```tsx
 * <ValueTabs defaultValue="account">
 *   <ValueTabList aria-label="Settings">
 *     <ValueTab value="account">Account</ValueTab>
 *     <ValueTab value="password">Password</ValueTab>
 *   </ValueTabList>
 *   <ValueTabPanel value="account">…</ValueTabPanel>
 *   <ValueTabPanel value="password">…</ValueTabPanel>
 * </ValueTabs>
 * ```
 *
 * {@link Tabs} takes its tabs as data and is the one to reach for when they
 * are data. This is for a fixed handful known when the markup is written,
 * where an `items` array would only restate it.
 *
 * - **The order is the document's.** The arrow keys walk the tabs as they sit
 *   in the list at the moment of the keypress, so a tab that is rendered
 *   conditionally takes its place without registering anywhere.
 * - **There is always a selection.** With no `value` and no `defaultValue` the
 *   first enabled tab stands in, and `onValueChange` is not called for it:
 *   a default is not a choice.
 * - **A disabled tab stays focusable by pointer and is skipped by the arrows**,
 *   as in {@link Tabs}, so it can still be announced as disabled.
 */
export function ValueTabs(props: ValueTabsComponentProps) {
  const [chosen, setChosen] = controllable<string | null>(
    () => props.value,
    () => props.defaultValue ?? null,
    (next) => {
      if (next !== null) props.onValueChange?.(next);
    },
  );

  // `ownedWrite`: a tab adopts while it is being built. The value is kept
  // beside the signal because writes are staged, and the second tab would
  // otherwise still read "nothing adopted" and take the place of the first.
  let first: string | null = null;
  const [adopted, setAdopted] = createSignal<string | null>(null, { ownedWrite: true });

  function value(): string | null {
    return chosen() ?? adopted();
  }
  function orientation(): Orientation {
    return props.orientation ?? "horizontal";
  }

  declareDirection(cells(props).dir);

  const owner = getOwner();
  if (owner !== null) {
    const context: ValueTabsContextValue = {
      value,
      select: (next) => {
        if (untrack(value) !== next) setChosen(next);
      },
      adopt: (next) => {
        if (first !== null) return;
        first = next;
        setAdopted(next);
      },
      baseId: id(),
      orientation,
      activationMode: () => props.activationMode ?? "automatic",
      isDisabled: () => props.isDisabled === true,
    };
    install(owner, ValueTabsContext, () => context);
  }

  const elementProps = mergeProps(
    filterDOMProps(fromProps(cells(props)), { global: true }),
    styleProps(cells(props)),
    {
      "data-orientation": orientation,
      "data-testid": () => props["data-testid"],
    },
  );

  return <div {...elementProps}>{props.children}</div>;
}

export interface ValueTabListComponentProps extends StyleProps {
  children?: Child;
  /** Whether the arrows wrap round the ends. @default true */
  loop?: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  ref?: RefTarget<HTMLDivElement>;
}

export function ValueTabList(props: ValueTabListComponentProps) {
  const tabs = requireValueTabs();
  const direction = useDirection();

  function onKeyDown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const list = event.currentTarget as HTMLElement;
    const from = event.target as HTMLElement;
    // A tablist nested in a panel of this one is its own list.
    if (from.getAttribute("role") !== "tab" || from.closest('[role="tablist"]') !== list) return;

    const horizontal = tabs.orientation() === "horizontal";
    const forward = direction() === "rtl" ? "ArrowLeft" : "ArrowRight";
    const backward = direction() === "rtl" ? "ArrowRight" : "ArrowLeft";

    const stops = [...list.querySelectorAll<HTMLElement>('[role="tab"]')].filter(
      (stop) =>
        stop.closest('[role="tablist"]') === list &&
        (stop === from || stop.getAttribute("aria-disabled") !== "true"),
    );
    const at = stops.indexOf(from);
    const enabled = stops.filter((stop) => stop.getAttribute("aria-disabled") !== "true");
    if (enabled.length === 0) return;

    function step(by: 1 | -1): HTMLElement | undefined {
      const next = at + by;
      if (next >= 0 && next < stops.length) return stops[next];
      if (props.loop === false) return undefined;
      return by === 1 ? stops[0] : stops[stops.length - 1];
    }

    let target: HTMLElement | undefined;
    if (event.key === "Home") target = enabled[0];
    else if (event.key === "End") target = enabled[enabled.length - 1];
    else if (horizontal && event.key === forward) target = step(1);
    else if (horizontal && event.key === backward) target = step(-1);
    else if (!horizontal && event.key === "ArrowDown") target = step(1);
    else if (!horizontal && event.key === "ArrowUp") target = step(-1);
    else return;

    event.preventDefault();
    // A disabled tab the walk started from is in `stops`, and landing back on
    // it after a full loop is not a move.
    if (target === undefined || target === from) return;
    target.focus();
  }

  const elementProps = mergeProps(
    filterDOMProps(fromProps(cells(props)), { global: true, labelable: true }),
    styleProps(cells(props)),
    {
      role: "tablist",
      "aria-orientation": tabs.orientation,
      "data-orientation": tabs.orientation,
      "data-testid": () => props["data-testid"],
      onKeyDown,
    },
  );

  return (
    <div {...elementProps} ref={mergeRefs(props.ref)}>
      {props.children}
    </div>
  );
}

export interface ValueTabComponentProps extends StyleProps {
  value: string;
  children?: Child;
  isDisabled?: boolean;
  "aria-label"?: string;
  ref?: RefTarget<HTMLButtonElement>;
}

export function ValueTab(props: ValueTabComponentProps) {
  const tabs = requireValueTabs();

  function isSelected(): boolean {
    return tabs.value() === props.value;
  }
  function isDisabled(): boolean {
    return tabs.isDisabled() || props.isDisabled === true;
  }

  if (!untrack(isDisabled)) tabs.adopt(untrack(() => props.value));

  const { hoverProps, isHovered } = hover({ isDisabled });
  const { focusProps, isFocused, isFocusVisible } = focusRing();

  function select(): void {
    if (!isDisabled()) tabs.select(props.value);
  }

  const elementProps = mergeProps(
    hoverProps,
    focusProps,
    filterDOMProps(fromProps(cells(props)), { global: true, labelable: true }),
    styleProps(cells(props)),
    {
      type: "button",
      role: "tab",
      id: () => valuePartId(tabs.baseId(), props.value, "tab"),
      "aria-selected": isSelected,
      "aria-disabled": () => isDisabled() || undefined,
      // Only the SELECTED tab controls a panel: the others control nothing
      // that is on the page.
      "aria-controls": () =>
        isSelected() ? valuePartId(tabs.baseId(), props.value, "tabpanel") : undefined,
      tabIndex: () => (isSelected() ? 0 : -1),
      "data-selected": isSelected,
      "data-focused": isFocused,
      "data-focus-visible": isFocusVisible,
      "data-hovered": isHovered,
      "data-disabled": isDisabled,
      "data-state": () => (isSelected() ? "active" : "inactive"),
      "data-orientation": tabs.orientation,
      "data-testid": () => props["data-testid"],
      onClick: select,
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key === "Enter" || event.key === " ") select();
      },
      onFocus: () => {
        if (tabs.activationMode() === "automatic") select();
      },
    },
  );

  return (
    <button {...elementProps} ref={mergeRefs(props.ref)}>
      {props.children}
    </button>
  );
}

export interface ValueTabPanelComponentProps extends StyleProps {
  value: string;
  children?: Child;
  /** Keep the panel in the document while another is showing, hidden. */
  forceMount?: boolean;
  "aria-label"?: string;
  ref?: RefTarget<HTMLDivElement>;
}

export function ValueTabPanel(props: ValueTabPanelComponentProps) {
  const domRef = makeRef<HTMLDivElement>();
  const tabs = requireValueTabs();

  function isSelected(): boolean {
    return tabs.value() === props.value;
  }
  const focusable = hasTabbableChild(domRef, () => (isSelected() ? props.value : null));

  const elementProps = mergeProps(
    filterDOMProps(fromProps(cells(props)), { global: true, labelable: true }),
    styleProps(cells(props)),
    {
      role: "tabpanel",
      id: () => valuePartId(tabs.baseId(), props.value, "tabpanel"),
      "aria-labelledby": () =>
        props["aria-label"] === undefined
          ? valuePartId(tabs.baseId(), props.value, "tab")
          : undefined,
      tabIndex: () => (focusable() ? undefined : 0),
      hidden: () => !isSelected(),
      "data-state": () => (isSelected() ? "active" : "inactive"),
      "data-orientation": tabs.orientation,
      "data-testid": () => props["data-testid"],
    },
  );

  return (
    <Show when={isSelected() || props.forceMount === true}>
      <div {...elementProps} ref={mergeRefs(domRef.set, props.ref)}>
        {props.children}
      </div>
    </Show>
  );
}

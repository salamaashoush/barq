/**
 * Dialogs, modals and popovers.
 *
 * A modal dialog is four separate obligations, and leaving any one out makes
 * the other three pointless:
 *
 * - Focus goes into it when it opens and back where it came from when it
 *   closes, and cannot leave while it is open.
 * - Everything else on the page is hidden from assistive technology, or the
 *   virtual cursor walks straight out of the dialog into content the user
 *   cannot see or reach.
 * - The page behind does not scroll.
 * - Escape closes it, and an interaction outside closes it if it is
 *   dismissable — the TOP one only, so a menu inside a dialog closes the menu.
 *
 * A popover is the same minus the modality: focus is contained but the rest of
 * the page is still there.
 */

import {
  cells,
  type Accessor,
  type Child,
  createEffect,
  type Incoming,
  isDev,
  onCleanup,
  onSettled,
  Show,
  createSignal,
  untrack,
} from "@barqjs/core";
import { Portal } from "@barqjs/web";
import { ref as makeRef, mergeRefs, type RefTarget } from "@barqjs/primitives/refs";

import { focusScope, type FocusScopeOptions } from "./focus.ts";
import { declaredDirection, useLocale } from "./i18n.ts";
import type { ElementRef } from "./interactions/press.ts";
import {
  alignOf,
  ariaHideOutside,
  dismissButtonProps,
  followOpen,
  keepVisible,
  modalOverlay,
  overlay,
  portalContainer,
  usePortalTarget,
  withPortalTarget,
  overlayPosition,
  overlayTrigger,
  overlayTriggerState,
  preventScroll,
  type Align,
  type AnchorRect,
  type Axis,
  type OverlayOptions,
  type OverlayTriggerState,
  type Placement,
} from "./overlays.ts";
import { OverlayArrowProvider } from "./overlay-arrow.tsx";
import { presence } from "./presence.ts";
import {
  access,
  type DOMProps,
  filterDOMProps,
  fromProps,
  id,
  type MaybeAccessor,
  clearTriggerSlot,
  mergeProps,
  type StyleProps,
  styleProps,
} from "./utils.ts";

export interface DialogOptions {
  /** @default "dialog" */
  role?: MaybeAccessor<"dialog" | "alertdialog" | undefined>;
  "aria-label"?: MaybeAccessor<string | undefined>;
  "aria-labelledby"?: MaybeAccessor<string | undefined>;
  "aria-describedby"?: MaybeAccessor<string | undefined>;
}

export interface DialogResult {
  dialogProps: DOMProps;
  /** For the heading that names the dialog. */
  titleProps: DOMProps;
  /** For the element that describes it. */
  descriptionProps: DOMProps;
  /** The same id, for a component that builds its own props. */
  descriptionId: Accessor<string>;
  /**
   * Whether a description is on screen, which is what makes the dialog point
   * at one.
   *
   * A dialog that names an `aria-describedby` no element carries is announced
   * with nothing where the description should be, so the attribute appears
   * only once something has registered and goes again when it leaves.
   */
  readonly describe: (has: boolean) => void;
  /** The same for the title, which is what makes the dialog point at it. */
  readonly title: (has: boolean) => void;
}

/**
 * A dialog's own props.
 *
 * `tabIndex={-1}` is not decoration: when a dialog holds nothing focusable,
 * focus has to land on the dialog itself or it falls to the body, outside the
 * focus scope that is supposed to be containing it.
 */
export function dialog(options: DialogOptions = {}): DialogResult {
  const titleId = id();
  const descriptionId = id();
  // A count and not a flag: two descriptions is a mistake, but one leaving
  // while the other stays must not take the attribute with it.
  // A description registers from its own component body, so the write is one
  // the body makes on purpose.
  const [described, setDescribed] = createSignal(0, { ownedWrite: true });
  const [titled, setTitled] = createSignal(0, { ownedWrite: true });
  // The title's id is written until the dialog has settled, which is all the
  // server ever renders: a title registers from an effect, and there are no
  // effects there. Once settled, it is written only while a title is present,
  // so a dialog without one points at nothing.
  const [settled, setSettled] = createSignal(false);
  onSettled(() => {
    setSettled(true);
  });
  function labelled(): string | undefined {
    return (
      access(options["aria-labelledby"]) ?? (titled() > 0 || !settled() ? titleId() : undefined)
    );
  }

  return {
    titleProps: { id: titleId },
    descriptionProps: { id: descriptionId },
    descriptionId,
    describe: (has) => setDescribed((n) => n + (has ? 1 : -1)),
    title: (has) => setTitled((n) => n + (has ? 1 : -1)),
    dialogProps: mergeProps(filterDOMProps(options, { labelable: true }), {
      role: () => access(options.role) ?? "dialog",
      tabIndex: -1,
      "aria-label": () => access(options["aria-label"]),
      "aria-labelledby": () =>
        access(options["aria-label"]) === undefined ? labelled() : undefined,
      // Only the fallback. `filterDOMProps` already forwarded the caller's
      // own, and `mergeProps` COMBINES this attribute rather than replacing
      // it, so returning it here again wrote it twice.
      "aria-describedby": () =>
        access(options["aria-describedby"]) === undefined && described() > 0
          ? descriptionId()
          : undefined,
    }),
  };
}

// ---------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------

export interface DialogComponentProps extends StyleProps {
  children?: Child;
  /** @default "dialog" */
  role?: "dialog" | "alertdialog";
  "aria-label"?: string;
  "aria-labelledby"?: string;
  /** In place of the description the dialog finds for itself. */
  "aria-describedby"?: string;
  ref?: RefTarget<HTMLElement>;
}

/**
 * The dialog itself, without any of the overlay behaviour.
 *
 * Use it inside {@link Modal} or {@link Popover}, which supply the focus
 * scope, the dismissal and the modality.
 *
 * ```tsx
 * <Dialog>
 *   <Heading slot="title">Delete?</Heading>
 *   <Button onPress={close}>Cancel</Button>
 * </Dialog>
 * ```
 */
export function Dialog(props: DialogComponentProps) {
  const domRef = makeRef<HTMLElement>();
  const options = fromProps(cells(props));
  const { dialogProps, titleProps, descriptionId, describe, title } = dialog(options);

  provideDialog({ titleProps, descriptionId, describe, title });

  if (isDev) {
    onSettled(() => {
      // After the title has had its chance to register, which happens as the
      // content settles.
      queueMicrotask(() => {
        const element = domRef();
        if (element === null || !element.isConnected) return;
        if (element.hasAttribute("aria-label") || element.hasAttribute("aria-labelledby")) return;
        console.warn(
          'A Dialog with no <Heading slot="title"> needs an aria-label or an aria-labelledby, or a screen reader announces it with no name.',
        );
      });
    });
  }

  const elementProps = mergeProps(
    dialogProps,
    filterDOMProps(options, { global: true }),
    styleProps(cells(props)),
    {
      "data-testid": () => props["data-testid"],
    },
  );

  return (
    <section {...elementProps} ref={mergeRefs(domRef.set, props.ref)}>
      {props.children}
    </section>
  );
}

export interface HeadingComponentProps extends StyleProps {
  children?: Child;
  /** `title` names the enclosing dialog. */
  slot?: "title";
  /** @default 3 */
  level?: 1 | 2 | 3 | 4 | 5 | 6;
}

/**
 * A heading. With `slot="title"` it becomes the enclosing dialog's name.
 *
 * The level is a real `<h1>`–`<h6>`, not `role="heading" aria-level`, because
 * the platform's own headings are what a screen reader's heading list is built
 * from.
 */
export function Heading(props: HeadingComponentProps) {
  const slots = getContext(DialogSlotsContext) ?? null;
  const title = slots?.titleProps ?? null;

  // Only a heading that says it is the title names the dialog, and only for
  // as long as it is there.
  createEffect(
    () => props.slot === "title",
    (isTitle) => {
      if (!isTitle || slots === null) return undefined;
      slots.title(true);
      return () => slots.title(false);
    },
  );

  const elementProps = mergeProps(
    filterDOMProps(fromProps(cells(props)), { global: true }),
    styleProps(cells(props)),
    {
      // The title names the dialog only when it says it is the title.
      id: () =>
        props.slot === "title" ? access(title?.id as MaybeAccessor<string | undefined>) : props.id,
      "aria-level": () => props.level ?? 3,
      "data-testid": () => props["data-testid"],
    },
  );

  return <h3 {...elementProps}>{props.children}</h3>;
}

export interface ModalComponentProps extends StyleProps, OverlayOptions {
  children?: Child;
  isOpen?: boolean;
  defaultOpen?: boolean;
  /** @default true */
  isDismissable?: boolean;
  isKeyboardDismissDisabled?: boolean;
  /**
   * Leave the page behind usable: Tab may leave, nothing behind is hidden from
   * assistive technology, the page still scrolls, and a press outside does not
   * close it. Escape still does. @default false
   */
  isNonModal?: boolean;
  /** Move focus inside when it opens. @default true */
  autoFocus?: boolean;
  /**
   * The class for the UNDERLAY — the element covering the page behind the
   * dialog.
   *
   * `class` styles the dialog. The underlay is a second element with a second
   * job, and a design system has to be able to dim the page: without this it
   * could only be reached by a global rule on `[data-barq-underlay]`, which
   * every modal on the page would then share.
   */
  underlayClass?: string;
  underlaySlot?: string;
  /**
   * Anything else the underlay should carry: a second class, a `data-*`, a
   * handler. A design system's own overlay part is written by the caller and
   * rendered here, so what the caller gave it has to arrive on this element.
   */
  underlayProps?: DOMProps;
  onOpenChange?: (isOpen: boolean) => void;
  /** The element `class` and `style` land on. */
  ref?: RefTarget<HTMLDivElement>;
}

interface DirectionOption {
  dir?: MaybeAccessor<string | undefined>;
}

/**
 * A modal: contained focus, an inert page behind it, no scrolling, and Escape.
 *
 * Renders nothing while closed. There is no hidden-but-present state, because
 * a dialog that exists in the DOM while closed is a dialog a screen reader can
 * still find.
 */
/** A `dir` the caller wrote on the component, which wins over the one in scope. */
function callerDirection(options: object): string | undefined {
  return access((options as DirectionOption).dir);
}

export function Modal(props: ModalComponentProps) {
  clearTriggerSlot();
  const options = fromProps(cells(props));
  const state = overlayTriggerState(options);
  // Read here, where the modal is written. What it draws is portalled out from
  // under the element that carries `dir`.
  const direction = declaredDirection();

  return (
    <ModalContents
      isOpen={state.isOpen()}
      onClose={state.close}
      isDismissable={props.isDismissable !== false}
      isKeyboardDismissDisabled={props.isKeyboardDismissDisabled === true}
      isNonModal={props.isNonModal === true}
      autoFocus={props.autoFocus !== false}
      underlayClass={props.underlayClass}
      underlaySlot={props.underlaySlot}
      underlayProps={props.underlayProps}
      class={props.class ?? props.className}
      style={props.style}
      // The global attributes, the global events and every `data-*` the caller
      // gave THIS component, forwarded to the element the caller can see. They
      // cannot be spread on `<ModalContents>` itself: it is a private component
      // with its own props, and a `data-slot` landing there would be a prop it
      // does not have rather than an attribute on the dialog.
      domProps={mergeProps(filterDOMProps(options, { global: true }), {
        dir: () => callerDirection(options) ?? direction(),
      })}
      contentRef={props.ref}
    >
      {props.children}
    </ModalContents>
  );
}

interface ContentsProps extends StyleProps {
  isOpen: boolean;
  onClose: () => void;
  isDismissable: boolean;
  isKeyboardDismissDisabled: boolean;
  isNonModal: boolean;
  autoFocus: boolean;
  underlayClass?: string;
  underlaySlot?: string;
  underlayProps?: DOMProps;
  /** What `Modal` filtered out of its own props for the dialog's element. */
  domProps?: DOMProps;
  contentRef?: RefTarget<HTMLDivElement>;
  children?: Child;
}

/**
 * The modal's body, mounted while it is open and for as long as it takes to
 * leave.
 *
 * A dialog that stays in the DOM while CLOSED is a dialog a screen reader can
 * still find, so there is no hidden-but-present state to style. `presence`
 * holds it only while the stylesheet is still drawing it, marked `data-closed`
 * — and when nothing is animating, that is no time at all.
 */
function ModalContents(props: ContentsProps) {
  // `<Show>`, not a bare `{() => …}`: a Cell at a component's root travels in
  // the array its caller places, and an array hole is ONE effect — so the
  // condition would become a dependency of whatever hole holds this component,
  // and opening the modal would rebuild every sibling around it.
  const target = usePortalTarget();
  // The ref lives HERE and the focus scope does not. The scope has to be
  // created with the content it contains, because its disposal is what restores
  // focus; the ref only has to outlive the content so the exit can be measured.
  const domRef = makeRef<HTMLDivElement>();
  const gate = presence({ isOpen: cells(props).isOpen, ref: domRef });

  return (
    <Show when={gate.isPresent()}>
      <Portal mount={portalContainer(target)}>
        <ModalBody
          domRef={domRef}
          isExiting={gate.isExiting()}
          onClose={props.onClose}
          isDismissable={props.isDismissable}
          isKeyboardDismissDisabled={props.isKeyboardDismissDisabled}
          isNonModal={props.isNonModal}
          autoFocus={props.autoFocus}
          underlayClass={props.underlayClass}
          underlaySlot={props.underlaySlot}
          underlayProps={props.underlayProps}
          domProps={props.domProps}
          contentRef={props.contentRef}
          class={props.class}
          style={props.style}
        >
          {props.children}
        </ModalBody>
      </Portal>
    </Show>
  );
}

interface BodyProps extends StyleProps {
  domRef: ReturnType<typeof makeRef<HTMLDivElement>>;
  isExiting: boolean;
  onClose: () => void;
  isDismissable: boolean;
  isKeyboardDismissDisabled: boolean;
  isNonModal: boolean;
  autoFocus: boolean;
  underlayClass?: string;
  underlaySlot?: string;
  underlayProps?: DOMProps;
  domProps?: DOMProps;
  contentRef?: RefTarget<HTMLDivElement>;
  children?: Child;
}

/**
 * Inside the `<Show>`, and that is the whole reason it is a component.
 *
 * The focus scope has to be created WITH the content it contains: closing the
 * modal disposes this subtree, and disposal is what restores focus to whatever
 * opened it. Called one level up — in `ModalContents`, beside the `<Show>` —
 * the scope outlives every open and close, so nothing was ever disposed and
 * focus was left on `<body>`. No test saw it: happy-dom leaves `activeElement`
 * on an element after it is removed, so the assertion passed for the wrong
 * reason.
 */
function ModalBody(props: BodyProps) {
  const domRef = props.domRef;
  const scope = focusScope({
    contain: () => !props.isNonModal,
    restoreFocus: true,
    autoFocus: () => props.autoFocus,
  });

  const state: OverlayTriggerState = {
    isOpen: () => true,
    setOpen: (open) => {
      if (!open) props.onClose();
    },
    open: () => {},
    close: () => props.onClose(),
    toggle: () => props.onClose(),
  };

  const { overlayProps, underlayProps, modalProps } = modalOverlay(
    {
      isDismissable: () => props.isDismissable && !props.isNonModal,
      isKeyboardDismissDisabled: () => props.isKeyboardDismissDisabled,
      isScrollDisabled: () => props.isNonModal,
      isNonModal: () => props.isNonModal,
      // Focus is free to leave a dialog that is not modal, and Escape still
      // belongs to it wherever focus went.
      shouldCloseOnEscapeAnywhere: () => props.isNonModal,
    },
    state,
    domRef,
  );

  const elementProps = mergeProps(
    overlayProps,
    modalProps,
    props.domProps ?? null,
    styleProps(cells(props)),
  );

  // The caller's class joins the component's own rather than replacing it,
  // and every other key is the caller's to set.
  const underlay = mergeProps(
    underlayProps,
    {
      class: () => props.underlayClass,
      // A `data-slot` like every other element in this package, and the reason
      // is a consumer's stylesheet: `[data-barq-underlay]` is one global rule
      // and cannot tell a dialog's backdrop from a sheet's. shadcn names them
      // separately (`cn-dialog-overlay`, `cn-sheet-overlay`) and so can anyone
      // styling these.
      "data-slot": () => props.underlaySlot,
    },
    // Taken once, as the body is built: the underlay's own attributes are
    // accessors already, and the set of them does not change while it is open.
    untrack(() => props.underlayProps) ?? null,
  );

  return (
    <div
      {...underlay}
      data-barq-underlay
      data-closed={props.isExiting ? "" : undefined}
      data-state={props.isExiting ? "closed" : "open"}
    >
      <span hidden ref={scope.startRef} />
      <div
        {...elementProps}
        data-non-modal={props.isNonModal ? "" : undefined}
        data-closed={props.isExiting ? "" : undefined}
        data-state={props.isExiting ? "closed" : "open"}
        ref={mergeRefs(domRef.set, props.contentRef)}
      >
        <Show when={props.isDismissable && !props.isNonModal}>
          <DismissButton onDismiss={props.onClose} />
        </Show>
        {props.children}
      </div>
      <span hidden ref={scope.endRef} />
    </div>
  );
}

export interface PopoverComponentProps extends StyleProps {
  children?: Child;
  /**
   * The element the popover is anchored to. Without it, the trigger in scope
   * ({@link providePopoverTrigger}) is.
   */
  triggerRef?: ElementRef;
  /**
   * A box to place against instead of the trigger's own, in client
   * coordinates. A context menu passes the point the pointer was at.
   */
  triggerRect?: AnchorRect | null;
  isOpen?: boolean;
  defaultOpen?: boolean;
  /** @default "bottom" */
  placement?: Placement;
  /** @default 8 */
  offset?: number;
  crossOffset?: number;
  shouldFlip?: boolean;
  containerPadding?: number;
  /** @default true */
  isDismissable?: boolean;
  isKeyboardDismissDisabled?: boolean;
  /**
   * Veto the dismissal a press outside would cause, for that press's target.
   * A press it vetoes reaches its target, as if the popover were not open.
   */
  shouldCloseOnInteractOutside?: (element: Element) => boolean;
  /** Hide the rest of the page from assistive technology. @default false */
  isModal?: boolean;
  /**
   * Opened from inside another popover, so it joins that one's group.
   *
   * A submenu sets it. Without it a popover portals to the body and counts as
   * a separate overlay, and a press inside it closes the one it came from.
   */
  isNested?: boolean;
  /**
   * Move focus in when it opens, hold it there, and give it back on closing.
   *
   * `false` for a popover that opens while the user is somewhere else and must
   * not take the keyboard from there: a hover card opened by resting the
   * pointer, or by focus arriving on its trigger, which a focus scope would
   * immediately pull away again.
   *
   * @default true
   */
  shouldContainFocus?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  /** The positioned element, which `class` and `style` land on. */
  ref?: RefTarget<HTMLDivElement>;
}

/**
 * A popover anchored to a trigger: positioned, dismissable, focus-contained.
 *
 * Not modal by default. A popover the user can still reach the page behind is
 * the right default for a menu or a colour picker; a date picker that must not
 * be escaped sets `isModal`.
 */
export function Popover(props: PopoverComponentProps) {
  clearTriggerSlot();
  const direction = declaredDirection();
  const domRef = makeRef<HTMLDivElement>();
  const options = fromProps(cells(props));
  const trigger = usePopoverTrigger();
  const own = overlayTriggerState(options);
  // The trigger in scope owns the state, unless this popover was told its own.
  function fromTrigger(): boolean {
    return trigger !== null && props.isOpen === undefined && props.defaultOpen === undefined;
  }
  const state: OverlayTriggerState = {
    isOpen: () => (fromTrigger() ? (trigger?.state.isOpen() ?? false) : own.isOpen()),
    setOpen: (open) => {
      if (fromTrigger()) trigger?.state.setOpen(open);
      else own.setOpen(open);
    },
    open: () => state.setOpen(true),
    close: () => state.setOpen(false),
    toggle: () => state.setOpen(!state.isOpen()),
  };
  const locale = useLocale();
  const group = usePopoverGroup();
  const nested = group !== null && props.isNested === true;
  const target = usePortalTarget();
  function mount(): Element | null {
    return nested
      ? ((access(group) as Element | null) ?? portalContainer(target))
      : portalContainer(target);
  }
  const gate = presence({ isOpen: state.isOpen, ref: domRef });

  return (
    <Show when={gate.isPresent()}>
      <Portal mount={mount()}>
        <PopoverOpen
          outer={cells(props)}
          forwardedRef={props.ref}
          domRef={domRef}
          state={state}
          trigger={trigger}
          group={group}
          nested={nested}
          direction={direction}
          localeDirection={() => locale().direction}
          isExiting={gate.isExiting()}
        >
          {props.children}
        </PopoverOpen>
      </Portal>
    </Show>
  );
}

interface PopoverOpenProps {
  outer: Incoming<PopoverComponentProps>;
  forwardedRef?: RefTarget<HTMLDivElement>;
  domRef: ReturnType<typeof makeRef<HTMLDivElement>>;
  state: OverlayTriggerState;
  trigger: ReturnType<typeof usePopoverTrigger>;
  group: ReturnType<typeof usePopoverGroup>;
  nested: boolean;
  direction: Accessor<"ltr" | "rtl" | undefined>;
  localeDirection: Accessor<"ltr" | "rtl">;
  isExiting: boolean;
  children?: Child;
}

function PopoverOpen(props: PopoverOpenProps) {
  const outer = props.outer;
  const options = fromProps(outer);
  const domRef = props.domRef;
  const state = props.state;
  const trigger = props.trigger;
  const group = props.group;
  const nested = props.nested;

  function containsFocus(): boolean {
    return (outer.shouldContainFocus?.() ?? access(trigger?.shouldContainFocus)) !== false;
  }
  function placement(): Placement {
    return outer.placement?.() ?? "bottom";
  }

  const arrowRef = makeRef<Element>();
  const position = overlayPosition({
    targetRef: () => access(outer.triggerRef?.() ?? trigger?.triggerRef),
    targetRect: () => outer.triggerRect?.() ?? null,
    overlayRef: domRef,
    arrowRef,
    placement,
    direction: () => props.localeDirection(),
    offset: () => outer.offset?.() ?? 8,
    crossOffset: () => outer.crossOffset?.(),
    shouldFlip: () => outer.shouldFlip?.(),
    containerPadding: () => outer.containerPadding?.(),
    isOpen: state.isOpen,
    onClose: state.close,
  });

  // A popover opened from INSIDE another one — a submenu — is portalled into
  // the outer popover's own container rather than into the body, so that the
  // two are one overlay as far as an outside press and `aria-hidden` are
  // concerned. Pressing a submenu item is not a press outside its menu.
  const groupRef = makeRef<HTMLDivElement>();

  const { overlayProps } = overlay(
    {
      isOpen: state.isOpen,
      onClose: state.close,
      isDismissable: () => outer.isDismissable?.() !== false,
      isKeyboardDismissDisabled: () => outer.isKeyboardDismissDisabled?.() === true,
      shouldCloseOnInteractOutside: (element) =>
        outer.shouldCloseOnInteractOutside?.()?.(element) ?? true,
      // Focus was never moved in, so Escape arrives wherever it already was.
      shouldCloseOnEscapeAnywhere: () => !containsFocus(),
      shouldCloseOnBlur: true,
      groupRef: nested ? group : groupRef,
    },
    domRef,
  );

  preventScroll({ isDisabled: () => !state.isOpen() || outer.isModal?.() !== true });

  // A modal popover hides the rest of the page. One that is not still has to
  // be exempt from whatever is hiding the page around it: a list opened from
  // inside a modal dialog is portalled out of the dialog, and the dialog's own
  // hiding would otherwise take it for more of the page behind.
  followOpen(
    () =>
      state.isOpen()
        ? ([
            ((nested ? access(group) : groupRef()) as Element | null) ?? null,
            outer.isModal?.() === true,
          ] as const)
        : null,
    (open) => {
      if (open === null || open[0] === null) return undefined;
      const [element, isModal] = open;
      return isModal ? ariaHideOutside([element], { shouldUseInert: true }) : keepVisible(element);
    },
  );

  const { elementProps, forwardedRef } = untrack(() => ({
    elementProps: mergeProps(
      overlayProps,
      position.overlayProps,
      trigger?.overlayProps ?? null,
      filterDOMProps(options, { global: true, labelable: true }),
      // Portalled out from under the element that carries `dir`.
      { dir: () => callerDirection(options) ?? props.direction() },
      styleProps(outer),
      {
        "data-placement": position.placement,
        "data-side": position.placement,
        "data-align": () => alignOf(placement()),
        "data-testid": () => outer["data-testid"]?.(),
      },
    ),
    forwardedRef: props.forwardedRef,
  }));

  const placed: PopoverPlacement = {
    side: position.placement,
    align: () => alignOf(placement()),
    isExiting: () => props.isExiting,
  };

  return (
    /* `display: contents` so the container lays nothing out. It exists to
        be a PLACE: what a nested popover portals into, and what
        `aria-hidden` and outside-press detection treat as the whole
        overlay. A nested popover passes the ROOT's container down rather
        than its own, so a submenu three deep is still one group. */
    <div ref={groupRef.set} style={{ display: "contents" }}>
      <PopoverGroupProvider value={nested && group !== null ? group : groupRef} placed={placed}>
        <OverlayArrowProvider
          value={{
            placement: position.placement,
            arrowProps: position.arrowProps,
            ref: arrowRef.set,
          }}
        >
          <PopoverBody
            elementProps={elementProps}
            domRef={domRef}
            forwardedRef={forwardedRef}
            isExiting={props.isExiting}
            containsFocus={containsFocus()}
            isModal={outer.isModal?.() === true}
            onDismiss={state.close}
          >
            {props.children}
          </PopoverBody>
        </OverlayArrowProvider>
      </PopoverGroupProvider>
    </div>
  );
}

interface PopoverBodyProps {
  elementProps: DOMProps;
  domRef: ReturnType<typeof makeRef<HTMLDivElement>>;
  forwardedRef?: RefTarget<HTMLDivElement>;
  isExiting: boolean;
  containsFocus: boolean;
  isModal: boolean;
  onDismiss: () => void;
  children?: Child;
}

/**
 * Inside the `<Show>`, for the same reason `ModalBody` is.
 *
 * The focus scope has to be created WITH the content it contains: closing the
 * popover disposes this subtree, and disposal is what restores focus to the
 * trigger. Called in `Popover`'s own body the scope outlives every open and
 * close, so nothing is ever disposed and focus is left on `<body>`.
 */
function PopoverBody(props: PopoverBodyProps) {
  const domRef = props.domRef;
  const setElement = mergeRefs(domRef.set, props.forwardedRef);

  // Read once: a popover does not change its mind about focus while it is open,
  // and a scope that came and went with a prop would restore focus mid-flight.
  if (!untrack(() => props.containsFocus)) {
    return (
      <div
        {...props.elementProps}
        data-closed={props.isExiting ? "" : undefined}
        data-state={props.isExiting ? "closed" : "open"}
        ref={setElement}
      >
        <Show when={props.isModal}>
          <DismissButton onDismiss={props.onDismiss} />
        </Show>
        {props.children}
        <Show when={props.isModal}>
          <DismissButton onDismiss={props.onDismiss} />
        </Show>
      </div>
    );
  }

  const scope = focusScope({ contain: true, restoreFocus: true, autoFocus: true });

  return (
    <>
      <span hidden ref={scope.startRef} />
      <div
        {...props.elementProps}
        data-closed={props.isExiting ? "" : undefined}
        data-state={props.isExiting ? "closed" : "open"}
        ref={setElement}
      >
        <Show when={props.isModal}>
          <DismissButton onDismiss={props.onDismiss} />
        </Show>
        {props.children}
        <Show when={props.isModal}>
          <DismissButton onDismiss={props.onDismiss} />
        </Show>
      </div>
      <span hidden ref={scope.endRef} />
    </>
  );
}

export interface DismissButtonComponentProps {
  /** Called when a screen reader activates it. */
  onDismiss?: () => void;
  /** @default "Dismiss", in the locale in scope */
  "aria-label"?: string;
  "aria-labelledby"?: string;
  id?: string;
}

/**
 * A button only a screen reader can find, that closes the overlay it is in.
 *
 * iOS VoiceOver has no Escape key: without one of these at the end of a
 * popover, swiping past its last element leaves the popover open behind the
 * user with no way back to close it.
 */
export function DismissButton(props: DismissButtonComponentProps) {
  const elementProps = mergeProps(
    dismissButtonProps(() => props.onDismiss?.()),
    filterDOMProps(fromProps(cells(props)), { labelable: true }),
  );
  return <button {...elementProps} />;
}

export interface DialogTriggerComponentProps {
  children?: Child;
  isOpen?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
}

/**
 * A trigger and the overlay it opens, sharing one piece of state.
 *
 * ```tsx
 * const state = useDialogTrigger();
 * <Button onPress={state.toggle}>Open</Button>
 * <Modal isOpen={state.isOpen()} onOpenChange={state.setOpen}>…</Modal>
 * ```
 */
export function DialogTrigger(props: Incoming<DialogTriggerComponentProps>) {
  const options = fromProps(props);
  const state = overlayTriggerState(options);
  const { triggerProps, overlayProps } = overlayTrigger({ type: "dialog" }, state);

  return provideDialogTrigger({ state, triggerProps, overlayProps }, () => props.children);
}

// ---------------------------------------------------------------------------
// Contexts
// ---------------------------------------------------------------------------

import { createContext, getContext, getOwner, install, provide } from "@barqjs/core";

/**
 * The container a group of popovers is portalled into.
 *
 * A ROOT popover renders one and offers it here; a nested one — a submenu —
 * portals into it rather than into the body. That is what keeps the two
 * together for `aria-hidden` and for outside-press detection while still
 * taking the nested one out of its trigger's DOM.
 */
const PopoverGroupContext = createContext<ElementRef | null>(null);

/**
 * What opens a popover, for a {@link Popover} written inside it with no
 * `triggerRef` and no `isOpen` of its own.
 */
export interface PopoverTriggerValue {
  /** The element the popover is anchored to. */
  triggerRef: ElementRef;
  /** Whether it is open, and how the popover closes it. */
  state: OverlayTriggerState;
  /** Props for the popover's own element: the id the trigger points at, handlers. */
  overlayProps?: DOMProps;
  /** @default true */
  shouldContainFocus?: MaybeAccessor<boolean | undefined>;
}

const PopoverTriggerContext = createContext<PopoverTriggerValue | null>(null);

/**
 * Offer a trigger to the popovers written inside `children`.
 *
 * A trigger of a new kind (a hover preview, a toolbar's overflow) provides
 * this and renders the ordinary `<Popover>`, rather than a popover component
 * of its own that passes the same four props through.
 */
export function providePopoverTrigger(value: PopoverTriggerValue, children: () => Child): Child {
  return provide(
    PopoverTriggerContext,
    () => value,
    () => children() as unknown,
  ) as Child;
}

/** The trigger in scope, if one was provided. */
export function usePopoverTrigger(): PopoverTriggerValue | null {
  return getContext(PopoverTriggerContext) ?? null;
}

/** The enclosing popover's container, if this is inside one. */
export function usePopoverGroup(): ElementRef | null {
  return getContext(PopoverGroupContext) ?? null;
}

/**
 * Where the enclosing popover ended up and whether it is on its way out.
 *
 * The popover's own element is the POSITIONER, and a design system names the
 * element inside it. A rule written `[data-slot="x"][data-side="top"]` needs
 * the side on that inner element, which only the popover knows.
 */
export interface PopoverPlacement {
  /** The side it is on, after any flip. */
  side: Accessor<Axis>;
  align: Accessor<Align>;
  /** Still drawn, and leaving. */
  isExiting: Accessor<boolean>;
}

const PopoverPlacementContext = createContext<PopoverPlacement | null>(null);

/** The enclosing popover's placement, if this is inside one. */
export function usePopoverPlacement(): PopoverPlacement | null {
  return getContext(PopoverPlacementContext) ?? null;
}

/**
 * `data-state`, `data-side` and `data-align` for an element inside a popover,
 * and nothing at all outside one.
 */
export function popoverStateProps(): DOMProps {
  const placed = usePopoverPlacement();
  if (placed === null) return {};
  return {
    "data-state": () => (placed.isExiting() ? "closed" : "open"),
    "data-side": placed.side,
    "data-align": placed.align,
  };
}

interface PopoverGroupProviderProps {
  value: ElementRef;
  placed: PopoverPlacement;
  children?: Child;
}

function PopoverGroupProvider(props: PopoverGroupProviderProps) {
  return provide(
    PopoverGroupContext,
    () => props.value,
    () =>
      provide(
        PopoverPlacementContext,
        () => props.placed,
        // A popover opened from inside this one has a trigger of its own.
        () =>
          provide(
            PopoverTriggerContext,
            () => null,
            () => props.children as unknown,
          ),
      ),
  );
}

export interface PortalProviderComponentProps {
  /**
   * Where overlays below here are rendered. Returning `null` means the body.
   *
   * A function rather than an element, because the container often does not
   * exist when the provider runs.
   */
  getContainer?: () => Element | null;
  children?: Child;
}

/**
 * Send every overlay below here somewhere other than the body.
 *
 * For an application rendering inside a shadow root, a fullscreen element or a
 * container it styles: an overlay portalled to the body leaves that subtree
 * and loses the styles, the theme and the containing block with it.
 */
export function PortalProvider(props: Incoming<PortalProviderComponentProps>) {
  // A scope of its own, so the container reaches what is INSIDE and nothing
  // beside it: installed on the ambient owner it was every later sibling's too.
  return withPortalTarget(
    () => {
      const container = props.getContainer?.()?.();
      return container instanceof Element ? container : null;
    },
    () => props.children,
  ) as never;
}

interface DialogSlots {
  titleProps: DOMProps;
  descriptionId: Accessor<string>;
  readonly describe: (has: boolean) => void;
  readonly title: (has: boolean) => void;
}

export interface DialogDescription {
  readonly id: Accessor<string>;
}

const DialogSlotsContext = createContext<DialogSlots | null>(null);

function provideDialog(slots: DialogSlots): void {
  const owner = getOwner();
  if (owner !== null) install(owner, DialogSlotsContext, () => slots);
}

/**
 * The props the enclosing dialog's title element must carry, and the
 * registration that makes the dialog point at it, for as long as the caller
 * is rendered: a design system's own heading names the dialog this way.
 */
export function useDialogTitle(): DOMProps | null {
  const slots = getContext(DialogSlotsContext);
  if (slots === null || slots === undefined) return null;
  slots.title(true);
  onCleanup(() => slots.title(false));
  return slots.titleProps;
}

/**
 * The props the enclosing dialog's description must carry, and the
 * registration that makes the dialog point at it.
 *
 * Calling this is what turns `aria-describedby` on, and leaving turns it off
 * again: a design system's `<DialogDescription>` is the only thing that knows
 * a description exists, and without this the paragraph under the title is read
 * only by someone who goes looking for it.
 */
export function useDialogDescription(): DialogDescription | null {
  const slots = getContext(DialogSlotsContext);
  if (slots === null || slots === undefined) return null;
  slots.describe(true);
  onCleanup(() => slots.describe(false));
  return { id: slots.descriptionId };
}

export interface DialogTriggerValue {
  state: OverlayTriggerState;
  triggerProps: DOMProps;
  overlayProps: DOMProps;
}

const DialogTriggerContext = createContext<DialogTriggerValue | null>(null);

/**
 * `provide`, not `install`: a component gets no scope of its own, so
 * installing on the ambient owner writes where its SIBLINGS read. Two dialog
 * triggers beside each other both run their bodies before either one's
 * children are built, and every child of both then sees the second one.
 */
function provideDialogTrigger(value: DialogTriggerValue, children: () => Child) {
  return provide(
    DialogTriggerContext,
    () => value,
    () => children() as unknown,
  );
}

/** The enclosing {@link DialogTrigger}'s state and props. */
export function useDialogTrigger(): DialogTriggerValue {
  const value = getContext(DialogTriggerContext);
  if (value === null || value === undefined) {
    throw new Error("This must be rendered inside a DialogTrigger.");
  }
  return value;
}

export type { FocusScopeOptions };
export type DialogState = Accessor<boolean>;

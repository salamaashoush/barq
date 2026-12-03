/**
 * Focus and blur, for the element itself and for its subtree.
 *
 * Two platform gaps are papered over here.
 *
 * A form control that is disabled while it has focus loses it, but Firefox
 * fires no event to say so, and no engine fires one when the focused element
 * is simply removed from the document. A component whose "is focused" state
 * never returns to false keeps a ring, or an open popover, on something that
 * is not there.
 *
 * The first is watched with a `MutationObserver` on the `disabled` attribute;
 * the second with a capturing `focus` listener on the document, which reports
 * where focus went instead.
 */

import { type Accessor, createSignal } from "@barqjs/core";
import { isServer } from "@barqjs/web";
import { tryCleanup } from "@barqjs/primitives/utils";
import { activeElement, contains, ownerDocument, targetElement } from "../dom.ts";
import { access, type DOMProps, type MaybeAccessor } from "../utils.ts";
import { globalListeners } from "./listeners.ts";

export interface FocusOptions {
  isDisabled?: MaybeAccessor<boolean | undefined>;
  onFocus?: (event: FocusEvent) => void;
  onBlur?: (event: FocusEvent) => void;
  onFocusChange?: (isFocused: boolean) => void;
}

export interface FocusResult {
  focusProps: DOMProps;
  /** Whether the element itself has focus. */
  isFocused: Accessor<boolean>;
}

interface DisabledBlurWatch {
  arm: (event: FocusEvent) => void;
  disconnect: () => void;
}

/**
 * A blur for a control that was disabled while focused.
 *
 * Returns the `focus` handler that arms the watch; it disarms itself on the
 * first `focusout`, which every engine but Firefox fires on its own, and the
 * observer then never gets the chance to fire a second one.
 */
function watchDisabledBlur(onBlur: (event: FocusEvent) => void): DisabledBlurWatch {
  const state = { isFocused: false, observer: null as MutationObserver | null };

  function disconnect(): void {
    state.observer?.disconnect();
    state.observer = null;
  }

  function arm(event: FocusEvent): void {
    const target = targetElement(event);
    if (
      !(target instanceof HTMLButtonElement) &&
      !(target instanceof HTMLInputElement) &&
      !(target instanceof HTMLTextAreaElement) &&
      !(target instanceof HTMLSelectElement)
    ) {
      return;
    }

    state.isFocused = true;

    target.addEventListener(
      "focusout",
      (out: Event) => {
        state.isFocused = false;
        if (target.disabled) onBlur(out as FocusEvent);
        disconnect();
      },
      { once: true },
    );

    disconnect();
    state.observer = new MutationObserver(() => {
      if (!state.isFocused || !target.disabled) return;
      disconnect();
      const related = target === activeElement(ownerDocument(target)) ? null : activeElement();
      target.dispatchEvent(new FocusEvent("blur", { relatedTarget: related }));
      target.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: related }));
    });
    state.observer.observe(target, { attributes: true, attributeFilter: ["disabled"] });
  }

  return { arm, disconnect };
}

/**
 * Focus for the element itself; anything a descendant does is ignored.
 *
 * ```tsx
 * const { focusProps, isFocused } = focused({ onFocusChange: (on) => open.set(on) });
 * <input {...focusProps} data-focused={isFocused} />
 * ```
 */
const ALWAYS_FALSE: Accessor<boolean> = () => false;
const EMPTY_PROPS: DOMProps = {};
const SERVER_FOCUS: FocusResult = { isFocused: ALWAYS_FALSE, focusProps: EMPTY_PROPS };
const SERVER_FOCUS_WITHIN: FocusWithinResult = {
  isFocusWithin: ALWAYS_FALSE,
  focusWithinProps: EMPTY_PROPS,
};

export function focused(options: FocusOptions = {}): FocusResult {
  if (isServer) return SERVER_FOCUS;
  const [isFocused, setIsFocused] = createSignal(false);

  function onBlur(event: FocusEvent): void {
    if (targetElement(event) !== event.currentTarget && event.currentTarget !== null) return;
    setIsFocused(false);
    options.onBlur?.(event);
    options.onFocusChange?.(false);
  }

  const disabledBlur = watchDisabledBlur(onBlur);
  tryCleanup(disabledBlur.disconnect);

  function onFocus(event: FocusEvent): void {
    // A handler chained before this one may already have moved focus.
    const target = targetElement(event);
    const active = activeElement(ownerDocument(target));
    if (target !== event.currentTarget || target !== active) return;

    setIsFocused(true);
    options.onFocus?.(event);
    options.onFocusChange?.(true);
    disabledBlur.arm(event);
  }

  function enabled(): boolean {
    return access(options.isDisabled) !== true;
  }

  return {
    isFocused,
    focusProps: {
      onFocus: (event: FocusEvent) => {
        if (enabled()) onFocus(event);
      },
      onBlur: (event: FocusEvent) => {
        if (enabled()) onBlur(event);
      },
    },
  };
}

export interface FocusWithinOptions {
  isDisabled?: MaybeAccessor<boolean | undefined>;
  onFocusWithin?: (event: FocusEvent) => void;
  onBlurWithin?: (event: FocusEvent) => void;
  onFocusWithinChange?: (isFocusWithin: boolean) => void;
}

export interface FocusWithinResult {
  focusWithinProps: DOMProps;
  /** Whether the element or anything inside it has focus. */
  isFocusWithin: Accessor<boolean>;
}

/**
 * Focus for the element and everything inside it.
 *
 * Bound to `focusin`/`focusout`, which bubble. `focus` and `blur` do not, so a
 * listener on a container never hears a child take focus.
 */
export function focusWithin(options: FocusWithinOptions = {}): FocusWithinResult {
  if (isServer) return SERVER_FOCUS_WITHIN;
  const [isFocusWithin, setIsFocusWithin] = createSignal(false);
  // What the handlers test. The signal is for readers: a write to it lands at
  // the next flush, and a handler that passes focus on to a child sends a
  // second arrival before then, which the signal would report as the first.
  let within = false;
  function setWithin(next: boolean): void {
    within = next;
    setIsFocusWithin(next);
  }
  const listeners = globalListeners();

  function onBlur(event: FocusEvent): void {
    const currentTarget = event.currentTarget as Element | null;
    if (currentTarget === null || !contains(currentTarget, targetElement(event))) return;

    // Focus moving between two children is not leaving. `relatedTarget` is
    // where it is going.
    if (!within || contains(currentTarget, event.relatedTarget as Element | null)) return;

    setWithin(false);
    listeners.removeAll();
    options.onBlurWithin?.(event);
    options.onFocusWithinChange?.(false);
  }

  function onFocus(event: FocusEvent): void {
    const currentTarget = event.currentTarget as Element | null;
    if (currentTarget === null || !contains(currentTarget, targetElement(event))) return;

    const target = targetElement(event);
    const doc = ownerDocument(target);
    if (within || activeElement(doc) !== target) return;

    setWithin(true);
    options.onFocusWithin?.(event);
    options.onFocusWithinChange?.(true);

    // No blur fires when the focused element is removed. A focus landing
    // outside is the evidence that it left.
    listeners.add(
      doc,
      "focus",
      (moved: Event) => {
        const next = targetElement(moved);
        if (!within || contains(currentTarget, next)) return;
        const synthetic = new FocusEvent("blur", { relatedTarget: next });
        Object.defineProperty(synthetic, "target", { value: currentTarget });
        Object.defineProperty(synthetic, "currentTarget", { value: currentTarget });
        onBlur(synthetic);
      },
      { capture: true },
    );
  }

  function enabled(): boolean {
    return access(options.isDisabled) !== true;
  }

  return {
    isFocusWithin,
    focusWithinProps: {
      onFocusIn: (event: FocusEvent) => {
        if (enabled()) onFocus(event);
      },
      onFocusOut: (event: FocusEvent) => {
        if (enabled()) onBlur(event);
      },
    },
  };
}

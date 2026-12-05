import { Dialog as AriaDialog, Heading, Modal, useDialogDescription } from "@barqjs/aria/dialog";
import { cells, Show, values } from "@barqjs/core";
import { firstThatWorks, layer } from "@barqjs/css";
import { X } from "@barqjs/lucide/icons/x";

import { Button, type ButtonProps } from "./button.tsx";

import "../theme/layers.ts";
import { box } from "../lib/shared-box.ts";
import { contrast } from "../lib/shared-contrast.ts";
import { icon } from "../lib/shared-icon.ts";
import { when } from "../lib/shared-when.ts";
import { text } from "../lib/shared-text.ts";
import {
  overlayFamily,
  OverlayPortal,
  registerUnderlay,
  type OverlayPortalProps,
  type OverlayRootProps,
} from "../lib/overlay.tsx";
import type { UiProps } from "../lib/props.ts";
import type { TriggerPartProps } from "../lib/trigger.tsx";
import { handedOn, named, uiProps } from "../lib/slot.ts";
import { srOnly } from "./sr-only.ts";

const ui = layer("barq.ui");

// A tenth of black and a blur, not half of black: the page behind stays
// readable and the dialog reads as a layer over it rather than a hole in it.
const overlay = ui({
  position: "fixed",
  inset: "0px",
  isolation: "isolate",
  zIndex: "50",
  animation:
    "enter var(--ui-animation-duration, var(--ui-duration, 0.15s)) var(--ui-ease, ease) var(--ui-animation-delay, 0s) var(--ui-animation-iteration-count, 1) var(--ui-animation-direction, normal) var(--ui-animation-fill-mode, none)",
  backgroundColor: "color-mix(in srgb, #000 10%, transparent)",
  "--ui-duration": "100ms",
  transitionDuration: "100ms",
  "--ui-enter-opacity": firstThatWorks("0", "calc(0/100)"),
  "@supports (color: color-mix(in lab, red, red))": {
    backgroundColor: "color-mix(in oklab, var(--color-black) 10%, transparent)",
  },
  "@supports (backdrop-filter: var(--tw))": {
    "&": {
      "--ui-backdrop-blur": "blur(var(--blur-xs))",
      "-webkit-backdrop-filter":
        "var(--ui-backdrop-blur,) var(--ui-backdrop-brightness,) var(--ui-backdrop-contrast,) var(--ui-backdrop-grayscale,) var(--ui-backdrop-hue-rotate,) var(--ui-backdrop-invert,) var(--ui-backdrop-opacity,) var(--ui-backdrop-saturate,) var(--ui-backdrop-sepia,)",
      backdropFilter:
        "var(--ui-backdrop-blur,) var(--ui-backdrop-brightness,) var(--ui-backdrop-contrast,) var(--ui-backdrop-grayscale,) var(--ui-backdrop-hue-rotate,) var(--ui-backdrop-invert,) var(--ui-backdrop-opacity,) var(--ui-backdrop-saturate,) var(--ui-backdrop-sepia,)",
    },
  },
  "[data-closed]": {
    animation:
      "exit var(--ui-animation-duration, var(--ui-duration, 0.15s)) var(--ui-ease, ease) var(--ui-animation-delay, 0s) var(--ui-animation-iteration-count, 1) var(--ui-animation-direction, normal) var(--ui-animation-fill-mode, none)",
    "--ui-animation-fill-mode": "forwards",
    "--ui-exit-opacity": firstThatWorks("0", "calc(0/100)"),
  },
});

const content = ui(box.shadow, box.outline, text.sm, when.closing, {
  position: "fixed",
  top: "calc(1 / 2 * 100%)",
  left: "calc(1 / 2 * 100%)",
  zIndex: "50",
  display: "flex",
  flexDirection: "column",
  width: "100%",
  maxWidth: "calc(100% - 2rem)",
  maxHeight: "calc(100% - 2rem)",
  // What does not fit scrolls inside the dialog rather than past the screen;
  // a `DialogBody` is what scrolls when there is one.
  overflowY: "auto",
  overscrollBehavior: "contain",
  "--ui-translate-x": "calc(calc(1 / 2 * 100%) * -1)",
  translate: "var(--ui-translate-x) var(--ui-translate-y)",
  "--ui-translate-y": "calc(calc(1 / 2 * 100%) * -1)",
  animation:
    "enter var(--ui-animation-duration, var(--ui-duration, 0.15s)) var(--ui-ease, ease) var(--ui-animation-delay, 0s) var(--ui-animation-iteration-count, 1) var(--ui-animation-direction, normal) var(--ui-animation-fill-mode, none)",
  gap: "calc(var(--spacing) * 4)",
  borderRadius: "calc(var(--radius) * 1.4)",
  backgroundColor: "var(--popover)",
  padding: "calc(var(--spacing) * 4)",
  color: "var(--popover-foreground)",
  "--ui-ring-shadow":
    "var(--ui-ring-inset,) 0 0 0 calc(1px + var(--ui-ring-offset-width)) var(--ui-ring-color, currentcolor)",
  "--ui-ring-color": "var(--foreground)",
  "--ui-duration": "100ms",
  transitionDuration: "100ms",
  "--ui-enter-opacity": firstThatWorks("0", "calc(0/100)"),
  "--ui-enter-scale": firstThatWorks("0.95", "calc(95*1%)"),
  "@supports (color: color-mix(in lab, red, red))": {
    "--ui-ring-color": "color-mix(in oklab, var(--foreground) 10%, transparent)",
  },
  "@media (width >= 40rem)": {
    "&": {
      maxWidth: "var(--container-sm)",
    },
    '[data-size="md"]': { maxWidth: "min(32rem, calc(100% - 2rem))" },
    '[data-size="lg"]': { maxWidth: "min(42rem, calc(100% - 2rem))" },
    '[data-size="xl"]': { maxWidth: "min(56rem, calc(100% - 2rem))" },
  },
});

// Pulled out to the content's edges, as the footer is, so its scrollbar sits
// at the dialog's edge and a field's focus ring at the side is not clipped.
const body = ui({
  flex: "1 1 auto",
  minHeight: "0px",
  overflowY: "auto",
  overscrollBehavior: "contain",
  marginInline: "calc(var(--spacing) * -4)",
  paddingInline: "calc(var(--spacing) * 4)",
  marginBlock: "calc(var(--spacing) * -1)",
  paddingBlock: "calc(var(--spacing) * 1)",
  // A hairline under the header once the body is scrolled: the first layer
  // scrolls with the content and covers the second, which stays put, until
  // the content moves away from the top.
  backgroundImage:
    "linear-gradient(var(--popover), var(--popover)), linear-gradient(var(--border), var(--border))",
  backgroundRepeat: "no-repeat",
  backgroundSize: "100% 2px, 100% 1px",
  backgroundPosition: "top, top",
  backgroundAttachment: "local, scroll",
});

const header = ui({
  display: "flex",
  flexDirection: "column",
  gap: "calc(var(--spacing) * 2)",
  ':is([data-slot="dialog-content"]:has([data-slot="dialog-close"]) *)': {
    paddingInlineEnd: "calc(var(--spacing) * 8)",
  },
});

// The footer is pulled out to the content's own edges and given the content's
// bottom corners, so the muted band reaches the sides rather than floating
// inside the padding.
const footer = ui({
  marginInline: "calc(var(--spacing) * -4)",
  marginBottom: "calc(var(--spacing) * -4)",
  display: "flex",
  flexDirection: "column-reverse",
  gap: "calc(var(--spacing) * 2)",
  borderEndEndRadius: "calc(var(--radius) * 1.4)",
  borderEndStartRadius: "calc(var(--radius) * 1.4)",
  borderTopStyle: "var(--ui-border-style)",
  borderTopWidth: "1px",
  backgroundColor: "var(--muted)",
  padding: "calc(var(--spacing) * 4)",
  "@supports (color: color-mix(in lab, red, red))": {
    backgroundColor: "color-mix(in oklab, var(--muted) 50%, transparent)",
  },
  "@media (width >= 40rem)": {
    "&": {
      flexDirection: "row",
      justifyContent: "flex-end",
    },
  },
});

const title = ui(text.heading, text.medium, {
  fontSize: "var(--text-base)",
  lineHeight: firstThatWorks("1", "var(--ui-leading, var(--text-base--line-height))"),
  "--ui-leading": "1",
});

const description = ui(text.sm, {
  color: "var(--muted-foreground)",
  ":is(& > *):is(a)": {
    textDecorationLine: "underline",
    textUnderlineOffset: "3px",
  },
  "@media (hover: hover)": {
    ":is(& > *):is(a):hover": {
      color: "var(--foreground)",
    },
  },
});

const close = ui(box.transition, box.outline, contrast.focus, icon.plain, icon.sized, {
  position: "absolute",
  top: "calc(var(--spacing) * 4)",
  insetInlineEnd: "calc(var(--spacing) * 4)",
  borderRadius: "var(--radius-xs)",
  opacity: "70%",
  "--ui-ring-offset-color": "var(--background)",
  transitionProperty: "opacity",
  "@media (hover: hover)": {
    ":hover": {
      opacity: "100%",
    },
  },
  ":is(:focus-visible, [data-focus-visible])": {
    "--ui-ring-shadow":
      "var(--ui-ring-inset,) 0 0 0 calc(2px + var(--ui-ring-offset-width)) var(--ui-ring-color, currentcolor)",
    boxShadow:
      "var(--ui-inset-shadow), var(--ui-inset-ring-shadow), var(--ui-ring-offset-shadow), var(--ui-ring-shadow), var(--ui-shadow)",
    "--ui-ring-color": "var(--ring)",
    "--ui-ring-offset-width": "2px",
    "--ui-ring-offset-shadow":
      "var(--ui-ring-inset,) 0 0 0 var(--ui-ring-offset-width) var(--ui-ring-offset-color)",
  },
  ":is(:disabled, [data-disabled])": {
    pointerEvents: "none",
  },
});

const family = overlayFamily("Dialog");

export interface DialogProps extends OverlayRootProps {}

/**
 * ```tsx
 * <Dialog>
 *   <DialogTrigger><Button>Delete</Button></DialogTrigger>
 *   <DialogContent>
 *     <DialogHeader>
 *       <DialogTitle>Delete the project?</DialogTitle>
 *       <DialogDescription>This cannot be undone.</DialogDescription>
 *     </DialogHeader>
 *     <DialogFooter><DialogClose>Cancel</DialogClose></DialogFooter>
 *   </DialogContent>
 * </Dialog>
 * ```
 *
 * `<DialogTrigger>` renders no element of its own: the button inside it picks
 * up `aria-haspopup`, `aria-expanded` and the press handler through a slot, so
 * focus goes to the control and returns to it when the dialog closes.
 *
 * The dialog is not in the document while closed. There is no exit animation
 * for the same reason — the element is gone the moment `isOpen` turns false —
 * which is the one visible difference from shadcn's.
 */
export function Dialog(props: DialogProps) {
  return <family.Root {...props} />;
}

export function DialogTrigger(props: TriggerPartProps) {
  return <family.Trigger {...props} />;
}

export interface DialogPortalProps extends OverlayPortalProps {}

/**
 * Names the container the dialog inside is rendered into.
 *
 * `<DialogContent>` portals itself, so this is only for sending it somewhere
 * other than the body: a shadow root, a fullscreen element. There is no
 * `forceMount`, because a closed dialog is not in the document at all.
 */
export function DialogPortal(props: DialogPortalProps) {
  return <OverlayPortal {...props} />;
}

/**
 * What the element behind the dialog looks like and carries.
 *
 * ```tsx
 * <Dialog>
 *   <DialogOverlay class={frosted} />
 *   <DialogContent>…</DialogContent>
 * </Dialog>
 * ```
 *
 * It renders nothing itself: the modal draws that element with its content, so
 * the two enter and leave together, and what this was given lands there.
 */
export function DialogOverlay(props: UiProps) {
  registerUnderlay(family.use(), uiProps("dialog-overlay", overlay, cells(props)));
  return <></>;
}

/** How wide a dialog may grow: 24, 32, 42 and 56rem, arc's `DetailSheet` scale. */
export type DialogSize = "sm" | "md" | "lg" | "xl";

export interface DialogContentProps extends UiProps {
  /** @default "sm" */
  size?: DialogSize;
  /** @default true */
  showCloseButton?: boolean;
  /** @default true */
  isDismissable?: boolean;
  isKeyboardDismissDisabled?: boolean;
  /** What the close button says to a screen reader. @default "Close" */
  closeLabel?: string;
  role?: "dialog" | "alertdialog";
}

export function DialogContent(props: DialogContentProps) {
  const { state, underlay, overlayId } = family.use();

  return (
    <Modal
      isOpen={state.isOpen()}
      onOpenChange={state.setOpen}
      isDismissable={props.isDismissable !== false}
      isKeyboardDismissDisabled={props.isKeyboardDismissDisabled === true}
      underlayClass={underlay() === null ? overlay : undefined}
      underlaySlot="dialog-overlay"
      underlayProps={underlay() ?? undefined}
      data-size={props.size ?? "sm"}
      {...values(handedOn(cells(props)))}
      class={ui(content, props.class, props.className)}
      data-slot={props["data-slot"] ?? "dialog-content"}
    >
      <AriaDialog
        {...values(named(cells(props)))}
        id={overlayId()}
        role={props.role ?? "dialog"}
        class={contents}
      >
        {props.children}
        <Show when={props.showCloseButton !== false}>
          <CornerClose label={props.closeLabel ?? "Close"} />
        </Show>
      </AriaDialog>
    </Modal>
  );
}

/**
 * The `<section>` `@barqjs/aria` renders for the dialog role lays nothing out;
 * the grid is on the modal around it, and `display: contents` keeps the section
 * out of it.
 */
const contents = ui({
  display: "contents",
});

export function DialogHeader(props: UiProps) {
  return <div {...uiProps("dialog-header", header, cells(props))}>{props.children}</div>;
}

/**
 * What scrolls when the dialog is taller than the screen, between a header
 * and a footer that stay where they are.
 *
 * ```tsx
 * <DialogContent size="lg">
 *   <DialogHeader>…</DialogHeader>
 *   <DialogBody>{examples}</DialogBody>
 *   <DialogFooter>…</DialogFooter>
 * </DialogContent>
 * ```
 */
export function DialogBody(props: UiProps) {
  return <div {...uiProps("dialog-body", body, cells(props))}>{props.children}</div>;
}

export interface DialogFooterProps extends UiProps {
  /** A `<DialogClose>` after the footer's own buttons. @default false */
  showCloseButton?: boolean;
  /** What that button says. @default "Close" */
  closeLabel?: string;
}

export function DialogFooter(props: DialogFooterProps) {
  return (
    <div {...uiProps("dialog-footer", footer, cells(props))}>
      {props.children}
      <Show when={props.showCloseButton === true}>
        <DialogClose>{props.closeLabel ?? "Close"}</DialogClose>
      </Show>
    </div>
  );
}

/** The dialog's accessible name. Every dialog needs one. */
export function DialogTitle(props: UiProps) {
  return (
    <Heading
      {...props}
      slot="title"
      data-slot={props["data-slot"] ?? "dialog-title"}
      class={ui(title, props.class, props.className)}
    />
  );
}

export function DialogDescription(props: UiProps) {
  const described = useDialogDescription();
  // The dialog points at this element, and only because the hook was called:
  // a description nothing references is read by whoever goes looking for it
  // and by nobody else.
  return (
    <p
      {...uiProps("dialog-description", description, cells(props))}
      id={props.id ?? described?.id()}
    >
      {props.children}
    </p>
  );
}

interface CornerCloseProps {
  label: string;
}

/** The ✕ in the corner. Not `<DialogClose>`, which is a real button with padding and a border. */
function CornerClose(props: CornerCloseProps) {
  const { state } = family.use();
  return (
    <button type="button" data-slot="dialog-close" class={close} onClick={() => state.close()}>
      <X />
      <span class={srOnly}>{props.label}</span>
    </button>
  );
}

export interface DialogCloseProps extends ButtonProps {}

/**
 * A button that closes the dialog.
 *
 * shadcn writes `<DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>`,
 * which is Radix cloning the child to attach a handler. This IS the button, and
 * it takes the same `variant` and `size` — nothing is cloned and nothing nests
 * a `<button>` inside a `<button>`.
 */
export function DialogClose(props: DialogCloseProps) {
  const { state } = family.use();
  return (
    <Button
      {...props}
      data-slot={props["data-slot"] ?? "dialog-close"}
      variant={props.variant ?? "outline"}
      onPress={(event) => {
        props.onPress?.(event);
        state.close();
      }}
    />
  );
}

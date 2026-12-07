import {
  type Accessor,
  type Child,
  Loading,
  Match,
  Show,
  Switch,
  children,
  lazy,
  untrack,
} from "@barqjs/core";
import { variants } from "@barqjs/css";
import { mediaQuery } from "@barqjs/primitives/media";
import { type Breakpoint, breakpointQuery } from "@barqjs/ui/conditions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  type DialogSize,
  DialogTitle,
  DialogTrigger,
} from "@barqjs/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@barqjs/ui/popover";

import { arcLayer as arc } from "../layer.ts";
import { Given } from "../lib/given.tsx";
import { type Customisable, parts } from "../lib/parts.ts";
import { openState } from "../lib/search-state.ts";
import { gap, layout, space } from "../style/index.ts";
import { useArcMessages } from "./messages.ts";
import * as english from "./english.ts";

const WORDS = {
  close: english.close,
};

export type OverlayPresentation = "dialog" | "popover" | "sheet";

export const responsiveOverlayStyles = variants({
  slots: {
    root: arc({}),
    // With something before the title, the two share a line and the
    // description runs under both.
    header: arc({
      "&:has(> [data-slot=responsive-overlay-leading])": {
        display: "grid",
        gridTemplateColumns: "auto minmax(0, 1fr)",
        alignItems: "center",
        columnGap: space.x1,
      },
    }),
    // An icon button's glyph on the edge the title starts from without one,
    // centred on the title and the corner close button beside it.
    leading: arc(layout.inlineRow, {
      marginInlineStart: `calc(${space.x1_5} * -1)`,
      marginBlock: "-4px",
    }),
    title: arc({}),
    description: arc({ gridColumn: "1 / -1" }),
    body: arc(layout.column, layout.minZeroBlock, gap[3], { overflowY: "auto" }),
    footer: arc({}),
  },
  variants: {
    presentation: {
      dialog: {
        root: arc({
          maxBlockSize: "calc(100dvh - 2rem)",
          gridTemplateRows: "auto minmax(0, 1fr) auto",
        }),
      },
      popover: {
        root: arc(layout.column, gap[3], {
          width: "min(22rem, calc(100vw - 2rem))",
          maxBlockSize: "min(36rem, calc(100dvh - 3rem))",
        }),
      },
      sheet: { body: arc({ paddingInline: space.x4 }) },
    },
  },
  defaults: { presentation: "dialog" },
});

export type ResponsiveOverlaySlots = ReturnType<typeof responsiveOverlayStyles>;
type Slots = ResponsiveOverlaySlots;

// A sheet is drawn only on a phone or under a finger, so its drawer code is
// fetched there, when one first renders, and a desktop page never pays for it.
// Its trigger while the sheet's code is on its way: a tap then opens the sheet
// as soon as it lands rather than doing nothing. Heard while capturing, since
// a pressed button stops the click from bubbling.
const waiting = arc({ display: "contents" });

const OverlaySheet = lazy(() => import("./responsive-overlay-sheet.tsx"), {
  export: "OverlaySheet",
});

export interface ResponsiveOverlayProps extends Customisable<Slots> {
  /** Names the overlay. */
  heading: Child;
  /** Before the heading, on its line: the way back from a second view. */
  leading?: Child;
  description?: Child;
  children?: Child;
  /** Its actions, at the foot. */
  footer?: Child;
  /**
   * The control that opens it: a `Button`, or anything that reads ui's
   * trigger slot. Leave it out to open it with `open`.
   */
  trigger?: Child;
  /** What it is on a wide screen with a fine pointer. @default "dialog" */
  desktop?: "dialog" | "popover";
  /** Which end of its trigger a popover lines up with. @default "start" */
  align?: "start" | "center" | "end";
  /** How wide the dialog may grow. A popover and a sheet keep their own width. @default "sm" */
  size?: DialogSize;
  /**
   * Below this viewport step, or under a coarse pointer whatever the width,
   * it is a sheet from the bottom. @default "md"
   */
  breakpoint?: Breakpoint;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * Read once: open while this search parameter is in the URL, so a link
   * (`?create`) opens it; its trigger still opens it without one, and closing
   * takes the parameter out.
   */
  param?: string;
  /** Read once: parameters the link set beside `param` (`?create&preset=`), taken out with it. */
  clearParams?: readonly string[];
  /** @default the provider's `close`, "Close" */
  closeLabel?: string;
}

/**
 * Whether the screen asks for a sheet: narrower than `breakpoint`, or a
 * finger whatever the width, which reaches the bottom of a tablet more
 * easily than a dialog in its middle.
 */
export function useCompactOverlay(breakpoint: Accessor<Breakpoint>): Accessor<boolean> {
  return mediaQuery(() => `${breakpointQuery(breakpoint(), "down")}, (pointer: coarse)`);
}

/**
 * One overlay that is what the screen suits: a dialog, or a popover beside
 * its trigger, on a wide screen with a mouse, and a sheet rising from the
 * bottom, dragged down to close, on a phone or under a finger.
 *
 * ```tsx
 * <ResponsiveOverlay heading="Filters" trigger={<Button>Filters</Button>} desktop="popover">
 *   <FilterFields />
 * </ResponsiveOverlay>
 * ```
 *
 * The same heading, description, body and footer in each, the same open
 * state across a change of presentation, and each one's own focus,
 * Escape and dismissal. A server, and a page being hydrated, draw the wide
 * one; the browser's answer takes over once hydration ends. With `param` its
 * open state is also a search parameter's, so a create dialog has a link.
 */
export function ResponsiveOverlay(props: ResponsiveOverlayProps) {
  const messages = useArcMessages(WORDS);
  const compact = useCompactOverlay(() => props.breakpoint ?? "md");
  const trigger = children(() => props.trigger);
  const { isOpen, setOpen } = openState({
    param: untrack(() => props.param),
    also: untrack(() => props.clearParams),
    open: () => props.open,
    defaultOpen: untrack(() => props.defaultOpen),
    onOpenChange: (next) => props.onOpenChange?.(next),
  });
  function presentation(): OverlayPresentation {
    return compact() ? "sheet" : (props.desktop ?? "dialog");
  }
  function cls() {
    return parts(responsiveOverlayStyles({ presentation: presentation() }), props.classes);
  }
  function root(): string {
    return arc(cls().root, props.class, props.className);
  }
  function leading() {
    return (
      <Given part={props.leading}>
        {(before) => (
          <div class={cls().leading} data-slot="responsive-overlay-leading">
            {before()}
          </div>
        )}
      </Given>
    );
  }
  function body() {
    return (
      <div class={cls().body} data-slot="responsive-overlay-body">
        {props.children}
      </div>
    );
  }

  return (
    <Switch>
      <Match when={presentation() === "sheet"}>
        <Loading
          fallback={
            <Show when={!trigger.isEmpty()}>
              <span
                class={waiting}
                ref={(element: HTMLElement) =>
                  element.addEventListener("click", () => setOpen(true), { capture: true })
                }
              >
                {props.trigger}
              </span>
            </Show>
          }
        >
          <OverlaySheet
            open={isOpen()}
            onOpenChange={setOpen}
            hasTrigger={!trigger.isEmpty()}
            trigger={props.trigger}
            heading={props.heading}
            leading={leading()}
            description={props.description}
            footer={props.footer}
            classes={cls()}
            root={root()}
          >
            {body()}
          </OverlaySheet>
        </Loading>
      </Match>
      <Match when={presentation() === "popover"}>
        <Popover isOpen={isOpen()} onOpenChange={setOpen}>
          <Show when={!trigger.isEmpty()}>
            <PopoverTrigger>{props.trigger}</PopoverTrigger>
          </Show>
          <PopoverContent
            class={root()}
            data-slot="responsive-overlay"
            data-presentation="popover"
            placement={props.align === "center" ? "bottom" : `bottom ${props.align ?? "start"}`}
          >
            <PopoverHeader class={cls().header}>
              {leading()}
              <PopoverTitle class={cls().title}>{props.heading}</PopoverTitle>
              <Given part={props.description}>
                {(description) => (
                  <PopoverDescription class={cls().description}>{description()}</PopoverDescription>
                )}
              </Given>
            </PopoverHeader>
            {body()}
            <Given part={props.footer}>
              {(footer) => (
                <div class={cls().footer} data-slot="responsive-overlay-footer">
                  {footer()}
                </div>
              )}
            </Given>
          </PopoverContent>
        </Popover>
      </Match>
      <Match when={presentation() === "dialog"}>
        <Dialog isOpen={isOpen()} onOpenChange={setOpen}>
          <Show when={!trigger.isEmpty()}>
            <DialogTrigger>{props.trigger}</DialogTrigger>
          </Show>
          <DialogContent
            class={root()}
            data-slot="responsive-overlay"
            data-presentation="dialog"
            size={props.size}
            closeLabel={props.closeLabel ?? messages().close}
          >
            <DialogHeader class={cls().header}>
              {leading()}
              <DialogTitle class={cls().title}>{props.heading}</DialogTitle>
              <Given part={props.description}>
                {(description) => (
                  <DialogDescription class={cls().description}>{description()}</DialogDescription>
                )}
              </Given>
            </DialogHeader>
            {body()}
            <Given part={props.footer}>
              {(footer) => <DialogFooter class={cls().footer}>{footer()}</DialogFooter>}
            </Given>
          </DialogContent>
        </Dialog>
      </Match>
    </Switch>
  );
}

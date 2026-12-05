import { type Child, Show, children, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { X } from "@barqjs/lucide/icons/x";
import { on } from "@barqjs/ui/conditions";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@barqjs/ui/dialog";

import { arcLayer as arc } from "../layer.ts";
import { Given } from "../lib/given.tsx";
import { type Customisable, parts } from "../lib/parts.ts";
import { openState } from "../lib/search-state.ts";
import {
  edge,
  gap,
  layout,
  panel,
  place,
  radius,
  space,
  surface,
  truncate,
} from "../style/index.ts";
import { useArcMessages } from "./messages.ts";
import * as english from "./english.ts";

const WORDS = {
  close: english.close,
};

export const tearsheetStyles = variants({
  slots: {
    root: arc(layout.column, gap[0], place.unpadded, place.screen, {
      borderRadius: "0px",
      insetBlockStart: "auto",
      insetBlockEnd: "0",
      translate: "-50% 0",
      '& [data-slot="dialog-close"]': {
        top: space.x6,
        insetInlineEnd: space.x6,
      },
      [on.md]: {
        width: "calc(100vw - 4rem)",
        maxWidth: "calc(100vw - 4rem)",
        height: "calc(100dvh - 3rem)",
        maxHeight: "calc(100dvh - 3rem)",
        borderStartStartRadius: radius.lg,
        borderStartEndRadius: radius.lg,
        borderEndStartRadius: "0px",
        borderEndEndRadius: "0px",
      },
    }),
    header: arc(edge.bottom, {
      paddingInlineStart: space.x6,
      paddingInlineEnd: space.x12,
      paddingBlockStart: "max(calc(var(--spacing) * 6), env(safe-area-inset-top))",
      paddingBlockEnd: space.x6,
    }),
    title: arc({}),
    description: arc({}),
    bar: arc(edge.bottom, layout.row, gap[2], place.padded, {
      alignItems: "center",
      paddingBlockStart: "max(calc(var(--spacing) * 2), env(safe-area-inset-top))",
    }),
    close: arc(layout.noShrink),
    heading: arc(layout.column, layout.grow, layout.minZero),
    barTitle: arc(truncate),
    actions: arc(layout.row, layout.noShrink, gap[2], { alignItems: "center" }),
    main: arc(layout.row, layout.grow, layout.minZeroBlock, { alignItems: "stretch" }),
    influencer: arc(panel.body, edge.end, surface.sunken, {
      order: "-1",
      flex: "0 0 18rem",
      padding: space.x4,
      [on.belowMd]: { display: "none" },
    }),
    body: arc(panel.body, layout.minZero, { padding: space.x6 }),
    footer: arc(panel.footer, layout.flush, {
      paddingInline: space.x6,
      paddingBlockStart: space.x4,
      borderEndStartRadius: "0px",
      borderEndEndRadius: "0px",
    }),
  },
  variants: {
    size: {
      wide: {},
      narrow: { root: arc({ [on.md]: { width: "min(48rem, calc(100vw - 4rem))" } }) },
      full: {
        root: arc({
          insetBlockStart: "0",
          [on.md]: {
            width: "100vw",
            maxWidth: "100vw",
            height: "100dvh",
            maxHeight: "100dvh",
            borderStartStartRadius: "0px",
            borderStartEndRadius: "0px",
          },
        }),
      },
    },
  },
  defaults: { size: "wide" },
});

type Slots = ReturnType<typeof tearsheetStyles>;

export interface TearsheetProps extends Customisable<Slots> {
  children?: Child;
  /** Names the tearsheet. */
  heading: Child;
  description?: Child;
  /** At the foot while the body scrolls: its actions. */
  footer?: Child;
  /**
   * A panel at the start beside the body: the steps of a long task, the
   * filters of a picker. Hidden on a compact window, where the body has the
   * screen.
   */
  influencer?: Child;
  /**
   * `narrow` keeps a long form to a readable measure on a wide screen;
   * `full` covers the whole screen at every size, for an editor.
   * @default "wide"
   */
  size?: "wide" | "narrow" | "full";
  /**
   * The primary actions, in a bar across the top with the close button at
   * its start and the heading cut to one line between: an editor's Save,
   * which stays in reach however long the body is.
   */
  actions?: Child;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Open while this search parameter is in the URL; closing takes it out. */
  param?: string;
  /** Read once: parameters the link set beside `param`, taken out with it. */
  clearParams?: readonly string[];
  /** @default false, so a long task is not lost to a stray press outside */
  isDismissable?: boolean;
  /** @default the provider's `close`, "Close" */
  closeLabel?: string;
}

/**
 * A large task in a layer over the page: creating a record with many
 * fields, reviewing a batch, a multi-step setup. The whole screen on a
 * phone, and on a wide one nearly all of it, rising from the bottom so the
 * page it came from shows above it.
 *
 * ```tsx
 * <Tearsheet heading="New campaign" footer={<SubmitButton />} influencer={<Steps />}>
 *   <CampaignForm />
 * </Tearsheet>
 * ```
 *
 * A modal dialog: focus moves in and stays, Escape closes, and a press
 * outside does not unless `isDismissable`. Its open state is the caller's,
 * its own, or a search parameter's, so the task has a link.
 *
 * An editor takes the whole screen with `size="full"` and its Save in
 * `actions`, in a bar across the top whose close button comes first, so it
 * is where focus starts.
 */
export function Tearsheet(props: TearsheetProps) {
  const messages = useArcMessages(WORDS);
  const actions = children(() => props.actions);
  const { isOpen, setOpen } = openState({
    param: untrack(() => props.param),
    also: untrack(() => props.clearParams),
    open: () => props.open,
    defaultOpen: untrack(() => props.defaultOpen),
    onOpenChange: (next) => props.onOpenChange?.(next),
  });
  function cls() {
    return parts(tearsheetStyles({ size: props.size }), props.classes);
  }
  return (
    <Dialog isOpen={isOpen()} onOpenChange={setOpen}>
      <DialogContent
        isDismissable={props.isDismissable === true}
        showCloseButton={actions.isEmpty()}
        closeLabel={props.closeLabel ?? messages().close}
        data-slot="tearsheet"
        data-size={props.size ?? "wide"}
        class={arc(cls().root, props.class, props.className)}
      >
        <Show
          when={!actions.isEmpty()}
          fallback={
            <DialogHeader class={cls().header}>
              <DialogTitle class={cls().title}>{props.heading}</DialogTitle>
              <Given part={props.description}>
                {(description) => (
                  <DialogDescription class={cls().description}>{description()}</DialogDescription>
                )}
              </Given>
            </DialogHeader>
          }
        >
          <div class={cls().bar} data-slot="tearsheet-bar">
            <DialogClose
              class={cls().close}
              data-slot="tearsheet-close"
              variant="ghost"
              size="icon"
              aria-label={props.closeLabel ?? messages().close}
            >
              <X aria-hidden="true" />
            </DialogClose>
            <div class={cls().heading} data-slot="tearsheet-heading">
              <DialogTitle class={arc(cls().title, cls().barTitle)}>{props.heading}</DialogTitle>
              <Given part={props.description}>
                {(description) => (
                  <DialogDescription class={arc(cls().description, cls().barTitle)}>
                    {description()}
                  </DialogDescription>
                )}
              </Given>
            </div>
            <div class={cls().actions} data-slot="tearsheet-actions">
              {props.actions}
            </div>
          </div>
        </Show>
        <div class={cls().main} data-slot="tearsheet-main">
          <div class={cls().body} data-slot="tearsheet-body">
            {props.children}
          </div>
          <Given part={props.influencer}>
            {(influencer) => (
              <aside class={cls().influencer} data-slot="tearsheet-influencer">
                {influencer()}
              </aside>
            )}
          </Given>
        </div>
        <Given part={props.footer}>
          {(footer) => <DialogFooter class={cls().footer}>{footer()}</DialogFooter>}
        </Given>
      </DialogContent>
    </Dialog>
  );
}

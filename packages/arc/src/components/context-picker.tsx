import { type Child, Loading, Show, createSignal, lazy, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ChevronDown } from "@barqjs/lucide/icons/chevron-down";
import { mountHost } from "@barqjs/ui/hosts";
import { Popover, PopoverContent, PopoverTrigger } from "@barqjs/ui/popover";
import { isServer } from "@barqjs/web";

import { arcLayer as arc } from "../layer.ts";
import { Given } from "../lib/given.tsx";
import { type Customisable, parts } from "../lib/parts.ts";
import {
  bg,
  edge,
  fg,
  gap,
  glyph,
  layout,
  menu,
  panel,
  rhythm,
  rounded,
  space,
  square,
  tone as tones,
  truncate,
  type,
} from "../style/index.ts";
import type { Tone } from "../theme/tokens.ts";
import { Button } from "@barqjs/ui/button";

/** One choice of a context: a network, a chain, an account, a compile target. */
export interface ContextOption {
  id: string;
  label: string;
  /** Under the label: where it is, how many chains, an address. */
  description?: string;
  /** A dot in a tone before the label: local, a test network, the main one. */
  tone?: Tone;
  /** Before the label where there is no `tone`. */
  icon?: Child;
  /** At the end of the row: a balance, a block height. */
  meta?: Child;
  /** Short words beside the label: "Read-only", "Indexer". */
  tags?: readonly string[];
  /** Why it cannot be chosen; the option shows, disabled, with this. */
  disabled?: string;
  /** More words it is found by, which are not shown. */
  keywords?: readonly string[];
}

/** Options under one heading. */
export interface ContextGroup {
  id: string;
  label: string;
  options: readonly ContextOption[];
  /** `grid` lays short options out in a grid: chain numbers. @default "list" */
  layout?: "list" | "grid";
}

export const contextPickerStyles = variants({
  slots: {
    trigger: arc(layout.minZero, {
      maxInlineSize: "16rem",
      blockSize: rhythm.listRow,
      paddingInline: space.x2,
    }),
    triggerLabel: arc(truncate),
    triggerMeta: arc(type.mono, fg.muted, type.numeric, layout.noShrink),
    // One width whatever it lists and whoever is chosen: sized to its
    // content, the popover changed width each time the header's account did.
    content: arc(layout.column, gap[0], {
      inlineSize: "20rem",
      maxInlineSize: "calc(100vw - 1rem)",
      padding: "0px",
      overflow: "hidden",
    }),
    header: arc(edge.bottom, panel.padded),
    footer: menu.footer,
    command: arc(menu.command, { backgroundColor: "transparent" }),
    // As tall as its options up to most of the window, so a list that fits
    // the screen is shown whole rather than scrolled inside a short box.
    list: arc({ maxHeight: "min(30rem, calc(100dvh - 14rem))" }),
    // A list's rows share one set of columns: the mark, the name, what it
    // is, its end value, and the tick. Every name is as wide as the widest, so
    // what follows starts on one edge down the list, and a part with no room
    // left is cut with an ellipsis rather than pushing its row's columns out.
    group: arc({
      '&:not([data-layout="grid"]) [data-slot=context-option]:not([hidden])': {
        display: "grid",
        gridColumn: "1 / -1",
        gridTemplateColumns: "subgrid",
        // Dense, so a cell goes to the first row its column is free in: the
        // tick follows the description in the markup, and placed in order it
        // fell to a second row.
        gridAutoFlow: "dense",
        columnGap: "0px",
        alignItems: "center",
      },
      '&[data-layout="grid"] [cmdk-group-items]': { gap: "2px" },
      '&[data-layout="grid"] [data-slot=context-option]': {
        justifyContent: "center",
        paddingInline: space.x1,
        fontFamily: "var(--font-mono)",
        fontVariantNumeric: "tabular-nums",
      },
      '&[data-layout="grid"] [data-slot=context-option-label]': { justifyContent: "center" },
    }),
    option: arc(layout.row, {
      alignItems: "center",
      "&[data-current]": { fontWeight: "var(--font-weight-medium)" },
    }),
    dot: arc(layout.noShrink, rounded.full, bg.toneSolid, {
      display: "inline-block",
      inlineSize: "0.5rem",
      blockSize: "0.5rem",
      marginInline: `calc((${rhythm.icon} - 0.5rem) / 2)`,
    }),
    // What leads a row is a glyph's size whatever it is, an icon or an
    // account's mark, so every row's words start on one line.
    lead: arc(layout.inlineCentre, layout.noShrink, fg.muted, square.icon, {
      gridColumn: "1",
      marginInlineEnd: space.x1_5,
      "& > *": { inlineSize: rhythm.icon, blockSize: rhythm.icon, flexShrink: "0" },
    }),
    // One line a row. The name and what it is are the row's own cells, so
    // this wrapper draws no box of its own.
    text: arc({ display: "contents" }),
    label: arc(layout.row, gap[1.5], layout.minZero, {
      gridColumn: "2",
      alignItems: "center",
    }),
    labelText: arc(truncate),
    description: arc(type.meta, truncate, {
      gridColumn: "3",
      minInlineSize: "0px",
      marginInlineStart: space.x2,
    }),
    tag: arc(type.meta, layout.noShrink),
    meta: arc(type.meta, type.numeric, layout.nowrap, {
      gridColumn: "4",
      justifySelf: "end",
      paddingInlineStart: space.x3,
    }),
    // At the row's end in a column of its own, so it takes no room from the
    // row's end value and the values stay on one edge down the list.
    check: arc(layout.inlineCentre, glyph.sm, layout.noShrink, fg.primary, square.icon, {
      gridColumn: "5",
      marginInlineStart: space.x1_5,
    }),
    // The chosen cell in the list's own selection fill, edged: a solid accent
    // block is the loudest thing in the popover for a chain number.
    chosenCell: arc({
      backgroundColor: "var(--muted)",
      boxShadow: "inset 0 0 0 1px var(--border-strong, var(--border))",
    }),
  },
});

export type ContextPickerSlots = ReturnType<typeof contextPickerStyles>;
type Slots = ContextPickerSlots;

export const TONES: Readonly<Record<Tone, string>> = {
  success: tones.success,
  warning: tones.warning,
  danger: tones.danger,
  info: tones.info,
  neutral: tones.neutral,
};

/** The chosen options: one, or one per group, a network and its chain. */
export type ContextValue = string | readonly string[] | undefined;

// The filter, its list and the palette's dialog are command and combobox
// code a page pays for only once a picker opens or the palette asks; hovering
// or focusing a trigger starts the download, so the first open rarely waits.
const PickerOptions = lazy(() => import("./context-picker-options.tsx"), {
  export: "PickerOptions",
});
const QuickPickDialog = lazy(() => import("./context-picker-options.tsx"), {
  export: "QuickPickDialog",
});

export interface ContextPickerTrigger {
  label: string;
  /** Before the label where there is no `tone`. */
  icon?: Child;
  tone?: Tone;
  /** After the label: a chain, a balance. */
  meta?: Child;
}

export interface ContextPickerProps extends Customisable<Slots> {
  /** Names the picker and its list: "Network". */
  label: string;
  /** The chosen option, or one per group, marked in the list. */
  value?: ContextValue;
  groups: readonly ContextGroup[];
  onSelect: (id: string) => void;
  /** What the button shows of the choice. */
  trigger: ContextPickerTrigger;
  /** Above the options: what the choice holds, a balance and an address. */
  header?: Child;
  /** Under the options: the actions around them, "A node by its URL", "Manage". */
  footer?: Child;
  /** Its words while empty. @default "Filter" */
  placeholder?: string;
}

/**
 * A context chosen in a title bar or a toolbar: the network, the chain, the
 * account, a compile target. A button shows the choice and opens its
 * options, grouped, each with a tone dot or an icon, a description, tags
 * and an end value, the chosen one ticked.
 *
 * ```tsx
 * <ContextPicker
 *   label="Network"
 *   value={network()}
 *   groups={[{ id: "local", label: "In the browser", options: [{ id: "dev", label: "development", tone: "success" }] }]}
 *   trigger={{ label: network(), tone: "success", meta: "Ch 0" }}
 *   onSelect={setNetwork}
 *   footer={<Button size="xs" variant="ghost" onPress={addNode}>A node by its URL</Button>}
 * />
 * ```
 *
 * Focus opens in a filter over the options, which the arrows walk and typing
 * narrows, as the palette's do; choosing one closes the popover. A disabled option shows why. A group
 * with `layout: "grid"` lays short options out in a grid. `quickPick` asks
 * for the same groups from the palette.
 */
export function ContextPicker(props: ContextPickerProps) {
  const [open, setOpen] = createSignal(false);
  function cls(): Slots {
    return parts(contextPickerStyles(), props.classes);
  }
  return (
    <Popover isOpen={open()} onOpenChange={setOpen}>
      <PopoverTrigger>
        <Button
          variant="ghost"
          size="sm"
          class={arc(cls().trigger, props.class, props.className)}
          data-slot="context-picker"
          aria-label={`${props.label}: ${props.trigger.label}`}
          onPointerEnter={() => void PickerOptions.preload()}
          onFocus={() => void PickerOptions.preload()}
        >
          <Show
            when={props.trigger.tone}
            fallback={
              <Show when={props.trigger.icon !== undefined}>
                <span class={cls().lead} aria-hidden="true">
                  {props.trigger.icon}
                </span>
              </Show>
            }
          >
            {(tone: () => Tone) => (
              <span class={arc(cls().dot, TONES[tone()])} data-tone={tone()} aria-hidden="true" />
            )}
          </Show>
          <span class={cls().triggerLabel}>{props.trigger.label}</span>
          <Show when={props.trigger.meta !== undefined}>
            <span class={cls().triggerMeta}>{props.trigger.meta}</span>
          </Show>
          <ChevronDown aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={6}
        class={cls().content}
        aria-label={props.label}
        data-slot="context-picker-content"
      >
        <Given part={props.header}>
          {(header) => (
            <div class={cls().header} data-slot="context-picker-header">
              {header()}
            </div>
          )}
        </Given>
        <Loading fallback={<div class={cls().list} data-slot="context-picker-loading" />}>
          <PickerOptions
            label={props.label}
            groups={props.groups}
            value={props.value}
            placeholder={props.placeholder}
            classes={cls()}
            onSelect={(id: string) => {
              setOpen(false);
              props.onSelect(id);
            }}
          />
        </Loading>
        <Given part={props.footer}>
          {(footer) => (
            <div class={cls().footer} data-slot="context-picker-footer">
              {footer()}
            </div>
          )}
        </Given>
      </PopoverContent>
    </Popover>
  );
}

export interface QuickPickOptions {
  /** Names the dialog. */
  title: string;
  /** The filter's words while empty. */
  placeholder?: string;
  groups: readonly ContextGroup[];
  /** The current choice, or one per group, ticked. */
  value?: ContextValue;
}

export interface Asked extends QuickPickOptions {
  settle: (id: string | undefined) => void;
}

const [asked, setAsked] = createSignal<Asked | undefined>(undefined);

/** Where `quickPick` draws, which `<ArcProvider>` mounts the first time it is asked. */
export function QuickPickHost() {
  const cls = contextPickerStyles();
  function finish(id: string | undefined): void {
    const question = untrack(asked);
    setAsked(undefined);
    question?.settle(id);
  }
  return (
    <Loading>
      <QuickPickDialog question={asked()} classes={cls} onFinish={finish} />
    </Loading>
  );
}

/**
 * Ask for one option from the palette's dialog, as an editor's quick pick
 * does: "Choose network", "Open example". Takes the `ContextPicker`'s groups,
 * so a picker in the title bar and its palette command list the same data.
 * Resolves the chosen id, or `undefined` when dismissed; asking again while
 * one is open answers the first `undefined`.
 *
 * ```ts
 * const id = await quickPick({ title: "Choose network", groups: networks() });
 * if (id !== undefined) select(id);
 * ```
 */
export function quickPick(options: QuickPickOptions): Promise<string | undefined> {
  if (isServer) return Promise.resolve(undefined);
  mountHost(QuickPickHost);
  return new Promise((resolve) => {
    setAsked((previous) => {
      previous?.settle(undefined);
      return { ...options, settle: resolve };
    });
  });
}

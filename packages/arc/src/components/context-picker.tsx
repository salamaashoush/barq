import { type Child, For, Show, createSignal, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Check } from "@barqjs/lucide/icons/check";
import { ChevronDown } from "@barqjs/lucide/icons/chevron-down";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@barqjs/ui/command";
import { mountHost } from "@barqjs/ui/hosts";
import { Popover, PopoverContent, PopoverTrigger } from "@barqjs/ui/popover";
import { srOnly } from "@barqjs/ui/sr-only";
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
  rounded,
  space,
  square,
  tone as tones,
  truncate,
  type,
} from "../style/index.ts";
import type { Tone } from "../theme/tokens.ts";
import { Button } from "@barqjs/ui/button";
import { useArcMessages } from "./messages.ts";
import * as english from "./english.ts";

const WORDS = {
  pickerFilter: english.pickerFilter,
  pickerNothing: english.pickerNothing,
  pickerCurrent: english.pickerCurrent,
};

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
    trigger: arc(layout.minZero, { maxInlineSize: "16rem" }),
    triggerLabel: arc(truncate),
    triggerMeta: arc(type.mono, fg.muted, type.numeric, layout.noShrink),
    content: arc(layout.column, { inlineSize: "22rem", padding: "0px", overflow: "hidden" }),
    header: arc(edge.bottom, { padding: space.x2_5 }),
    footer: arc(layout.row, gap[1], edge.top, bg.sunken, {
      flexWrap: "wrap",
      padding: space.x1_5,
    }),
    command: arc({ backgroundColor: "transparent" }),
    list: arc({ maxBlockSize: "min(24rem, 60vh)" }),
    group: arc({
      '&[data-layout="grid"] [cmdk-group-items]': { gap: "2px" },
      '&[data-layout="grid"] [data-slot=context-option]': {
        justifyContent: "center",
        paddingInline: space.x1,
        fontFamily: "var(--font-mono)",
        fontVariantNumeric: "tabular-nums",
      },
      '&[data-layout="grid"] [data-slot=context-option-label]': { justifyContent: "center" },
    }),
    option: arc(layout.row, gap[2], {
      alignItems: "center",
      minBlockSize: "2rem",
      "&[data-current]": { fontWeight: "var(--font-weight-medium)" },
    }),
    dot: arc(layout.noShrink, rounded.full, bg.toneSolid, square.x2, { display: "inline-block" }),
    lead: arc(layout.inlineCentre, layout.noShrink, glyph.sm, fg.muted),
    text: arc(layout.column, layout.minZero, layout.grow, { gap: "1px" }),
    label: arc(layout.row, gap[1.5], layout.minZero, { alignItems: "center" }),
    labelText: arc(truncate),
    description: arc(type.meta, truncate),
    tag: arc(type.meta, rounded.sm, edge.all, layout.noShrink, {
      paddingInline: space.x1,
      lineHeight: "1.25",
    }),
    meta: arc(type.meta, type.numeric, layout.noShrink, layout.pushEnd),
    check: arc(glyph.sm, layout.noShrink, fg.primary),
    chosenCell: arc(bg.primary, fg.onPrimary),
  },
});

type Slots = ReturnType<typeof contextPickerStyles>;

const TONES: Readonly<Record<Tone, string>> = {
  success: tones.success,
  warning: tones.warning,
  danger: tones.danger,
  info: tones.info,
  neutral: tones.neutral,
};

interface OptionRowProps {
  option: ContextOption;
  grid: boolean;
  current: boolean;
  classes: Slots;
  onSelect: () => void;
}

/** One option as both the picker and `quickPick` draw it. */
function OptionRow(props: OptionRowProps) {
  const messages = useArcMessages(WORDS);
  const option = props.option;
  const c = props.classes;
  return (
    <CommandItem
      value={`${option.label} ${option.id}`}
      keywords={[
        ...(option.keywords ?? []),
        ...(option.description === undefined ? [] : [option.description]),
      ]}
      disabled={option.disabled !== undefined}
      class={arc(c.option, props.grid && props.current ? c.chosenCell : undefined)}
      data-slot="context-option"
      data-current={props.current ? "" : undefined}
      title={option.disabled}
      onSelect={() => props.onSelect()}
    >
      <Show when={!props.grid}>
        <Show
          when={option.tone}
          fallback={
            <Show when={option.icon !== undefined}>
              <span class={c.lead} aria-hidden="true">
                {option.icon}
              </span>
            </Show>
          }
        >
          {(tone: () => Tone) => (
            <span class={arc(c.dot, TONES[tone()])} data-tone={tone()} aria-hidden="true" />
          )}
        </Show>
      </Show>
      <span class={c.text}>
        <span class={c.label} data-slot="context-option-label">
          <span class={c.labelText}>{option.label}</span>
          <For each={option.tags ?? []}>{(tag: string) => <span class={c.tag}>{tag}</span>}</For>
        </span>
        <Show when={!props.grid && (option.disabled ?? option.description) !== undefined}>
          <span class={c.description}>{option.disabled ?? option.description}</span>
        </Show>
      </span>
      <Show when={!props.grid && option.meta !== undefined}>
        <span class={c.meta}>{option.meta}</span>
      </Show>
      <Show when={props.current && !props.grid}>
        <Check class={c.check} aria-hidden="true" />
      </Show>
      <Show when={props.current}>
        <span class={srOnly}>{messages().pickerCurrent}</span>
      </Show>
    </CommandItem>
  );
}

/** The chosen options: one, or one per group, a network and its chain. */
export type ContextValue = string | readonly string[] | undefined;

const GRID = "repeat(auto-fill, minmax(2.75rem, 1fr))";

function chosen(value: ContextValue, id: string): boolean {
  return typeof value === "string" ? value === id : (value?.includes(id) ?? false);
}

interface OptionListProps {
  groups: readonly ContextGroup[];
  value: ContextValue;
  placeholder: string | undefined;
  classes: Slots;
  onSelect: (id: string) => void;
}

function OptionList(props: OptionListProps) {
  const messages = useArcMessages(WORDS);
  return (
    <>
      <CommandInput placeholder={props.placeholder ?? messages().pickerFilter} />
      <CommandList class={props.classes.list}>
        <CommandEmpty>{messages().pickerNothing}</CommandEmpty>
        <For each={props.groups}>
          {(group: ContextGroup) => (
            <CommandGroup
              heading={group.label}
              class={props.classes.group}
              data-layout={group.layout ?? "list"}
              columns={group.layout === "grid" ? GRID : undefined}
            >
              <For each={group.options}>
                {(option: ContextOption) => (
                  <OptionRow
                    option={option}
                    grid={group.layout === "grid"}
                    current={chosen(props.value, option.id)}
                    classes={props.classes}
                    onSelect={() => props.onSelect(option.id)}
                  />
                )}
              </For>
            </CommandGroup>
          )}
        </For>
      </CommandList>
    </>
  );
}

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
        >
          <Show
            when={props.trigger.tone}
            fallback={<Show when={props.trigger.icon !== undefined}>{props.trigger.icon}</Show>}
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
        <Command label={props.label} class={cls().command}>
          <OptionList
            groups={props.groups}
            value={props.value}
            placeholder={props.placeholder}
            classes={cls()}
            onSelect={(id) => {
              setOpen(false);
              props.onSelect(id);
            }}
          />
        </Command>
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

interface Asked extends QuickPickOptions {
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
    <CommandDialog
      isOpen={asked() !== undefined}
      onOpenChange={(next) => {
        if (!next) finish(undefined);
      }}
      title={asked()?.title}
      data-slot="quick-pick"
    >
      <Show when={asked()} keyed>
        {(question: Asked) => (
          <OptionList
            groups={question.groups}
            value={question.value}
            placeholder={question.placeholder ?? question.title}
            classes={cls}
            onSelect={finish}
          />
        )}
      </Show>
    </CommandDialog>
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

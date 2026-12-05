import { For, Show, onSettled } from "@barqjs/core";
import { Check } from "@barqjs/lucide/icons/check";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@barqjs/ui/command";
import { srOnly } from "@barqjs/ui/sr-only";

import { arcLayer as arc } from "../layer.ts";
import type { Tone } from "../theme/tokens.ts";
import {
  type Asked,
  type ContextGroup,
  type ContextOption,
  type ContextPickerSlots,
  type ContextValue,
  TONES,
} from "./context-picker.tsx";
import { useArcMessages } from "./messages.ts";
import * as english from "./english.ts";

type Slots = ContextPickerSlots;

const WORDS = {
  pickerFilter: english.pickerFilter,
  pickerNothing: english.pickerNothing,
  pickerCurrent: english.pickerCurrent,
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
  // Why it is disabled, or what it is, unless that is its own name again.
  function described(): string | undefined {
    const text = option.disabled ?? option.description;
    return text === option.label ? undefined : text;
  }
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
        <Show when={!props.grid && described() !== undefined}>
          <span class={c.description}>{described()}</span>
        </Show>
      </span>
      <Show when={props.current && !props.grid}>
        <span class={c.check} data-slot="context-option-check" aria-hidden="true">
          <Check />
        </span>
      </Show>
      <Show when={!props.grid && option.meta !== undefined}>
        <span class={c.meta}>{option.meta}</span>
      </Show>
      <Show when={props.current}>
        <span class={srOnly}>{messages().pickerCurrent}</span>
      </Show>
    </CommandItem>
  );
}

const GRID = "repeat(auto-fill, minmax(2.75rem, 1fr))";
/**
 * A list's columns, which every row takes as its own: mark, name,
 * description, end value, tick. A name is as wide as the widest up to most of
 * the list, so it is cut only when it truly has no room, and the tick's
 * column is at the end and empty-width until a row is chosen.
 */
const LIST = "auto fit-content(70%) minmax(0, 1fr) auto auto";

function chosen(value: ContextValue, id: string): boolean {
  return typeof value === "string" ? value === id : (value?.includes(id) ?? false);
}

export interface OptionListProps {
  groups: readonly ContextGroup[];
  inputRef?: (input: HTMLInputElement) => void;
  value: ContextValue;
  placeholder: string | undefined;
  classes: Slots;
  onSelect: (id: string) => void;
}

function OptionList(props: OptionListProps) {
  const messages = useArcMessages(WORDS);
  return (
    <>
      <CommandInput
        placeholder={props.placeholder ?? messages().pickerFilter}
        ref={(element: HTMLInputElement) => props.inputRef?.(element)}
      />
      <CommandList class={props.classes.list}>
        <CommandEmpty>{messages().pickerNothing}</CommandEmpty>
        <For each={props.groups}>
          {(group: ContextGroup) => (
            <CommandGroup
              heading={group.label}
              class={props.classes.group}
              data-layout={group.layout ?? "list"}
              columns={group.layout === "grid" ? GRID : LIST}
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

export interface PickerOptionsProps extends OptionListProps {
  label: string;
}

/** A `ContextPicker`'s filter and options, inside its popover. */
export function PickerOptions(props: PickerOptionsProps) {
  let input: HTMLInputElement | undefined;
  // A picker opened before this module arrived put focus on the popover
  // itself, having nothing else to focus; the filter takes it once it is here.
  // A header's copy button is the first thing the popover can focus, and it
  // is not where a picker starts either. That one is taken a frame later,
  // after the popover has placed its own first focus: taking it in the same
  // turn closed the popover under it.
  onSettled(() => {
    const active = document.activeElement;
    if (input === undefined || active === null || active === document.body) return undefined;
    if (active !== input && active.contains(input)) {
      input.focus();
      return undefined;
    }
    const frame = requestAnimationFrame(() => {
      const now = document.activeElement;
      const picker = input?.closest("[data-slot=context-picker-content]");
      if (input === undefined || now === null || now === input) return;
      if (picker?.contains(now) === true && now.closest("[data-slot=command]") === null) {
        input.focus();
      }
    });
    return () => cancelAnimationFrame(frame);
  });
  return (
    <Command label={props.label} class={props.classes.command}>
      <OptionList
        groups={props.groups}
        value={props.value}
        placeholder={props.placeholder}
        classes={props.classes}
        onSelect={props.onSelect}
        inputRef={(element) => {
          input = element;
        }}
      />
    </Command>
  );
}

export interface QuickPickDialogProps {
  question: Asked | undefined;
  classes: Slots;
  onFinish: (id: string | undefined) => void;
}

/** `quickPick`'s question in the palette's dialog. */
export function QuickPickDialog(props: QuickPickDialogProps) {
  return (
    <CommandDialog
      isOpen={props.question !== undefined}
      onOpenChange={(next) => {
        if (!next) props.onFinish(undefined);
      }}
      title={props.question?.title}
      data-slot="quick-pick"
    >
      <Show when={props.question} keyed>
        {(question: Asked) => (
          <OptionList
            groups={question.groups}
            value={question.value}
            placeholder={question.placeholder ?? question.title}
            classes={props.classes}
            onSelect={props.onFinish}
          />
        )}
      </Show>
    </CommandDialog>
  );
}

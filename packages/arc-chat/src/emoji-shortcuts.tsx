import { createMemo } from "@barqjs/core";
import { useLocale } from "@barqjs/aria/i18n";
import { LexicalTypeaheadMenuPlugin, basicTypeaheadTriggerMatch } from "@barqjs/lexical";
import { $createTextNode } from "lexical";

import { type Customisable, parts, useArcMessages } from "@barqjs/arc";
import { arcLayer as arc } from "@barqjs/arc/style";
import { TypeaheadList, TypeaheadOption, editorSignal, typeaheadStyles } from "@barqjs/arc-editor";

import { type EmojiDataset, type EmojiSource, loadEmoji, searchEmoji } from "./emoji-data.ts";
import * as english from "@barqjs/arc/english";

const WORDS = {
  emojiSuggestions: english.emojiSuggestions,
  loadingEmoji: english.loadingEmoji,
  noEmojiFound: english.noEmojiFound,
};

type Slots = ReturnType<typeof typeaheadStyles>;

export interface EmojiShortcutsProps extends Customisable<Slots> {
  /** Where the emoji come from. @default English, from emojibase, loaded on the first `:` */
  source?: EmojiSource;
  /** At most this many offered. @default 8 */
  limit?: number;
}

/**
 * `:` and two letters offer the emoji whose names start with them (`:thu`
 * offers 👍), inserted as the character itself. The list loads on the first
 * `:`, from the same data `EmojiPicker` reads.
 */
export function EmojiShortcuts(props: EmojiShortcutsProps) {
  const messages = useArcMessages(WORDS);
  const locale = useLocale();
  function cls(): Slots {
    return parts(typeaheadStyles(), props.classes);
  }
  const [query, setQuery] = editorSignal<string | null>(null);
  const [dataset, setDataset] = editorSignal<EmojiDataset | null>(null);
  let asked = false;
  const options = createMemo(() => {
    const typed = query();
    const data = dataset();
    if (typed === null || data === null) return [];
    return searchEmoji(data, typed.replace(/_/g, " "))
      .slice(0, props.limit ?? 8)
      .map(
        (entry) =>
          new TypeaheadOption(entry.emoji, entry.label, entry.emoji, {
            icon: () => entry.emoji,
          }),
      );
  });
  return (
    <LexicalTypeaheadMenuPlugin<TypeaheadOption<string>>
      triggerFn={basicTypeaheadTriggerMatch(":", {
        minLength: 2,
        maxLength: 30,
        punctuation: "\\.,\\?!:;",
      })}
      onQueryChange={(value) => {
        setQuery(value);
        if (value === null || asked) return;
        asked = true;
        void loadEmoji(props.source, locale().locale).then(setDataset, () => {
          asked = false;
        });
      }}
      options={options()}
      anchorClassName={arc(cls().menu, props.class, props.className)}
      menuLabel={messages().emojiSuggestions}
      onSelectOption={(option, node, close) => {
        const text = $createTextNode(option.value);
        if (node === null) return;
        node.replace(text);
        text.select(option.value.length, option.value.length);
        close();
      }}
      menuRenderFn={(menu) => (
        <TypeaheadList
          menu={menu}
          cls={cls()}
          status={dataset() === null ? messages().loadingEmoji : messages().noEmojiFound}
          option={(option) => (
            <>
              <span class={cls().emoji} aria-hidden="true">
                {option.value}
              </span>
              <span class={cls().label}>{option.label}</span>
            </>
          )}
        />
      )}
    />
  );
}

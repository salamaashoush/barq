import { For, Show, createSignal } from "@barqjs/core";
import { Grid, Inline, Stack, Text } from "@barqjs/arc";
import { EmojiButton, EmojiPicker, arabicEmoji } from "@barqjs/arc-chat";

export default function Emoji() {
  const [picked, setPicked] = createSignal<readonly string[]>([]);
  function add(emoji: string): void {
    setPicked([...picked(), emoji].slice(-12));
  }
  return (
    <Grid columns={{ base: 1, cqLg: 2 }} gap={6}>
      <Stack gap={2}>
        <Text size="sm" weight="medium">
          EmojiPicker inline
        </Text>
        <EmojiPicker onSelect={add} aria-label="Pick an emoji" />
      </Stack>
      <Stack gap={4}>
        <Stack gap={2}>
          <Text size="sm" weight="medium">
            EmojiButton popovers
          </Text>
          <Inline gap={4} align="center" wrap>
            <Inline gap={1.5} align="center">
              <EmojiButton onSelect={add} />
              <Text size="xs" color="muted">
                Ghost
              </Text>
            </Inline>
            <Inline gap={1.5} align="center">
              <EmojiButton onSelect={add} label="React with an emoji" variant="outline" />
              <Text size="xs" color="muted">
                Outline
              </Text>
            </Inline>
            <Inline gap={1.5} align="center">
              <EmojiButton
                onSelect={add}
                label="اختر رمزًا تعبيريًا"
                source={arabicEmoji}
                variant="outline"
                size="sm"
              />
              <Text size="xs" color="muted">
                Arabic (try "قلب")
              </Text>
            </Inline>
          </Inline>
        </Stack>
        <div role="status">
          <Show
            when={picked().length > 0}
            fallback={
              <Text size="sm" color="muted">
                Pick an emoji to see it here.
              </Text>
            }
          >
            <Inline gap={1} align="center" wrap>
              <For each={picked()}>{(emoji) => <Text size="lg">{emoji}</Text>}</For>
            </Inline>
          </Show>
        </div>
      </Stack>
    </Grid>
  );
}

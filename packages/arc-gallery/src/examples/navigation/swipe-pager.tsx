import { For, createSignal } from "@barqjs/core";
import { pan } from "@barqjs/aria/interactions";
import { createSpring } from "@barqjs/primitives/animation";
import { Button, Inline, Stack, Text } from "@barqjs/arc";
import { layer } from "@barqjs/css";

const gallery = layer("gallery");
const viewport = gallery({
  overflow: "hidden",
  width: "100%",
  maxWidth: "28rem",
  borderRadius: "var(--radius-lg)",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "var(--border)",
  cursor: "grab",
  ":focus-visible": { outline: "2px solid var(--ring)", outlineOffset: "2px" },
});
const track = gallery({ display: "flex", willChange: "transform" });
const page = gallery({
  flex: "0 0 100%",
  height: "10rem",
  display: "grid",
  placeItems: "center",
  backgroundColor: "var(--muted)",
  color: "var(--foreground)",
  fontSize: "var(--text-lg)",
  userSelect: "none",
});

const PAGES = ["Overview", "Activity", "Members", "Billing"] as const;
/** How far ahead a release is projected, in seconds of its own speed. */
const PROJECTION = 0.2;

/**
 * A pager turned by a pan and carried by a spring: the spring holds still
 * under the finger, and a release hands it the finger's speed, so a flick
 * turns a page that a slow drag of the same length would not.
 */
export default function SwipePager() {
  const [index, setIndex] = createSignal(0);
  // In pages, so a resize needs nothing: the track is moved by a share of its
  // own width. A pixel speed becomes pages per second by the page's width.
  const offset = createSpring(0, { stiffness: 300, damping: 30, precision: 0.001 });
  let element: HTMLElement | null = null;
  let width = 1;

  function go(to: number, velocity?: number): void {
    const next = Math.min(PAGES.length - 1, Math.max(0, to));
    setIndex(next);
    offset.to(next, velocity);
  }

  function pages(pixels: number): number {
    return -pixels / width;
  }

  const { panProps } = pan({
    axis: "x",
    onPanStart: () => {
      width = element?.clientWidth ?? 1;
    },
    onPan: (event) => {
      const at = index() + pages(event.offsetX);
      // Past either end the track gives a third as much.
      const edge = Math.min(PAGES.length - 1, Math.max(0, at));
      offset.jump(edge + (at - edge) / 3);
    },
    onPanEnd: (event) => {
      const projected = pages(event.offsetX + event.velocityX * PROJECTION);
      const step = Math.abs(projected) > 0.5 ? Math.sign(projected) : 0;
      go(index() + step, pages(event.velocityX));
    },
    onPanCancel: () => go(index()),
  });

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === "ArrowRight") go(index() + 1);
    else if (event.key === "ArrowLeft") go(index() - 1);
    else return;
    event.preventDefault();
  }

  return (
    <Stack gap={3}>
      <div
        ref={(found: HTMLElement) => {
          element = found;
        }}
        class={viewport}
        role="group"
        aria-roledescription="pager"
        aria-label="Project sections"
        tabIndex={0}
        data-testid="swipe-pager"
        onKeyDown={onKeyDown}
        {...panProps}
      >
        {/* Laid out left to right in either direction, so a page further on is always to the left of the finger. */}
        <div
          class={track}
          dir="ltr"
          style={{ transform: `translateX(${String(-offset.value() * 100)}%)` }}
        >
          <For each={PAGES}>
            {(name, at) => (
              <section class={page} aria-hidden={at() !== index() ? "true" : undefined}>
                {name}
              </section>
            )}
          </For>
        </div>
      </div>
      <Inline gap={2} align="center">
        <Button variant="outline" isDisabled={index() === 0} onPress={() => go(index() - 1)}>
          Previous
        </Button>
        <Text size="sm" color="muted" numeric data-testid="swipe-pager-page">
          {index() + 1} of {PAGES.length}
        </Text>
        <Button
          variant="outline"
          isDisabled={index() === PAGES.length - 1}
          onPress={() => go(index() + 1)}
        >
          Next
        </Button>
      </Inline>
    </Stack>
  );
}

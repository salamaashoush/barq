import { type Child, Show, children, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Button } from "@barqjs/ui/button";
import { on } from "@barqjs/ui/conditions";
import { Spinner } from "@barqjs/ui/spinner";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import { fg, gap, layout, place, space, surface, type } from "../style/index.ts";
import { ResponsiveOverlay } from "./responsive-overlay.tsx";
import { SegmentedControl } from "./segmented-control.tsx";

export type VersionCompareReason = "stale" | "taken";

type Side = "mine" | "saved";

export const versionCompareStyles = variants({
  slots: {
    root: arc({ [on.md]: { maxWidth: "56rem" } }),
    switcher: arc({ [on.sm]: { display: "none" } }),
    panes: arc(layout.minZero, gap[4], {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(min(18rem, 100%), 1fr))",
    }),
    pane: arc(layout.column, layout.minZero, gap[2]),
    paneHidden: arc({ [on.belowSm]: { display: "none" } }),
    paneHeading: arc(type.overline, fg.muted),
    paneBody: arc(surface.card, layout.minZero, layout.scrollBlock, {
      padding: space.x4,
      maxHeight: "60dvh",
    }),
    loading: arc(layout.centre, place.paddedBar, { minHeight: "10rem" }),
    footer: arc(layout.row, layout.end, layout.wrap, gap[2]),
  },
});

export type VersionCompareSlots = ReturnType<typeof versionCompareStyles>;

export interface VersionCompareProps extends Customisable<VersionCompareSlots> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Why the two versions differ: `"stale"` when someone saved concurrently, or
   * `"taken"` when editing control was transferred to another collaborator.
   */
  reason: VersionCompareReason;
  /** Collaborator's name, shown when `reason === "taken"`. */
  holder?: string;
  /** The local unsaved version rendered in the app's own view. */
  mine: Child;
  /** The currently saved server version, or `null` while loading. */
  saved: Child | null;
  onKeepMine: () => void;
  onKeepSaved: () => void;
  pending?: boolean;
  title?: string;
  mineLabel?: string;
  savedLabel?: string;
  keepMineLabel?: string;
  keepSavedLabel?: string;
}

/**
 * Side-by-side rendered conflict resolution dialog comparing local unsaved edits
 * against the latest saved version. Collapses to a segmented switcher on narrow
 * viewports and disables dismissal while a resolution request is in flight.
 */
export function VersionCompare(props: VersionCompareProps) {
  const [shown, setShown] = createSignal<Side>("mine", { ownedWrite: true });
  const saved = children(() => props.saved);

  function cls(): VersionCompareSlots {
    return parts(versionCompareStyles(), props.classes);
  }

  function mineLabel(): string {
    return props.mineLabel ?? "Your version";
  }

  function savedLabel(): string {
    return props.savedLabel ?? "Saved version";
  }

  function description(): string {
    if (props.reason === "taken") {
      const who = props.holder ?? "Someone else";
      return `${who} took over editing while you had unsaved changes. Compare both versions and choose which one to keep.`;
    }
    return "A newer version was saved while you were editing. Compare both versions and choose which one to keep.";
  }

  return (
    <ResponsiveOverlay
      class={cls().root}
      open={props.open}
      onOpenChange={(next) => {
        if (props.pending !== true) props.onOpenChange(next);
      }}
      heading={props.title ?? "Compare versions"}
      description={description()}
      footer={
        <div class={cls().footer}>
          <Button
            type="button"
            variant="outline"
            disabled={props.pending === true || saved.isEmpty()}
            onPress={() => props.onKeepSaved()}
          >
            {props.keepSavedLabel ?? "Keep saved version"}
          </Button>
          <Button
            type="button"
            disabled={props.pending === true}
            onPress={() => props.onKeepMine()}
          >
            {props.keepMineLabel ?? "Keep my version"}
          </Button>
        </div>
      }
    >
      <div
        class={arc(layout.column, gap[4], props.class, props.className)}
        data-slot="version-compare"
      >
        <div class={cls().switcher}>
          <SegmentedControl
            aria-label="Version to view"
            value={shown()}
            onChange={(val) => setShown(val === "saved" ? "saved" : "mine")}
            items={[
              { value: "mine", label: mineLabel() },
              { value: "saved", label: savedLabel() },
            ]}
          />
        </div>
        <div class={cls().panes}>
          <section
            aria-label={mineLabel()}
            class={arc(cls().pane, shown() !== "mine" ? cls().paneHidden : undefined)}
            data-slot="version-compare-mine"
          >
            <h3 class={cls().paneHeading}>{mineLabel()}</h3>
            <div class={cls().paneBody}>{props.mine}</div>
          </section>
          <section
            aria-label={savedLabel()}
            class={arc(cls().pane, shown() !== "saved" ? cls().paneHidden : undefined)}
            data-slot="version-compare-saved"
          >
            <h3 class={cls().paneHeading}>{savedLabel()}</h3>
            <div class={cls().paneBody}>
              <Show
                when={!saved.isEmpty()}
                fallback={
                  <div class={cls().loading}>
                    <Spinner />
                  </div>
                }
              >
                {props.saved}
              </Show>
            </div>
          </section>
        </div>
      </div>
    </ResponsiveOverlay>
  );
}

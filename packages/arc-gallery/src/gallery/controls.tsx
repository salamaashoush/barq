import { For, Show } from "@barqjs/core";
import {
  Button,
  Field,
  FieldLabel,
  Inline,
  Kbd,
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
  type Segment,
  SegmentedControl,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  Separator,
  Stack,
  Switch,
  ThemeToggle,
  ToggleGroup,
  ToggleGroupItem,
  openCommandMenu,
} from "@barqjs/arc";
import { gap, interaction, layout, radius, space } from "@barqjs/arc/style";
import { layer } from "@barqjs/css";
import { Monitor } from "@barqjs/lucide/icons/monitor";
import { RotateCcw } from "@barqjs/lucide/icons/rotate-ccw";
import { Search } from "@barqjs/lucide/icons/search";
import { SlidersHorizontal } from "@barqjs/lucide/icons/sliders-horizontal";
import { Smartphone } from "@barqjs/lucide/icons/smartphone";
import { Tablet } from "@barqjs/lucide/icons/tablet";
import { on } from "@barqjs/ui/conditions";

import { ECOSYSTEM_LINKS } from "./asset.ts";
import { PRESET_GROUPS, type Preset, type SettingsApi } from "./settings.ts";

const gallery = layer("gallery");

const bar = gallery(layout.row, gap[1.5]);
const crossLinks = gallery({
  display: { default: "none", [on.lg]: "inline-flex" },
  alignItems: "center",
  gap: space.x3,
  marginInlineEnd: space.x1,
});
const crossLink = gallery({
  fontSize: "0.75rem",
  fontWeight: 500,
  color: "var(--muted-foreground)",
  textDecoration: "none",
  whiteSpace: "nowrap",
  ":hover": {
    color: "var(--foreground)",
  },
});
const panel = gallery({
  width: "21rem",
  maxWidth: "calc(100vw - 2rem)",
  padding: space.x4,
});
const wide = gallery(layout.fill);
const searchLabel = gallery({ display: { default: "none", [on.md]: "inline" } });
const searchKbd = gallery({ display: { default: "none", [on.md]: "inline-flex" } });
const viewports = gallery({ display: { default: "none", [on.md]: "flex" } });
const viewportItem = gallery(interaction.segment, {
  ":first-child": {
    borderStartStartRadius: radius.sm,
    borderEndStartRadius: radius.sm,
  },
  ":last-child": {
    borderStartEndRadius: radius.sm,
    borderEndEndRadius: radius.sm,
  },
});
const contrastRow = gallery({
  justifyContent: "space-between",
  alignItems: "center",
  gap: space.x3,
});
const titleRow = gallery({
  justifyContent: "space-between",
  alignItems: "center",
  gap: space.x2,
  minHeight: space.x8,
});

const VIEWPORT_ICONS = { desktop: Monitor, tablet: Tablet, phone: Smartphone } as const;

const DENSITY_ITEMS: readonly Segment[] = [
  { value: "compact", label: "Compact" },
  { value: "comfortable", label: "Comfortable" },
  { value: "spacious", label: "Spacious" },
];

const DIRECTION_ITEMS: readonly Segment[] = [
  { value: "ltr", label: "LTR · English" },
  { value: "rtl", label: "RTL · Arabic" },
];

export interface ControlsProps {
  api: SettingsApi;
}

/** The gallery's top bar: search, the viewport frame, the look, light and dark. */
export function Controls(props: ControlsProps) {
  function settings() {
    return props.api.settings();
  }
  return (
    <div class={bar} data-slot="gallery-controls">
      <div class={crossLinks}>
        <For each={ECOSYSTEM_LINKS}>
          {(item) => (
            <a href={item.href} class={crossLink}>
              {item.label}
            </a>
          )}
        </For>
      </div>
      <Button variant="outline" size="sm" onPress={() => openCommandMenu()}>
        <Search />
        <span class={searchLabel}>Search components</span>
        <Kbd class={searchKbd}>⌘K</Kbd>
      </Button>
      <ToggleGroup
        class={viewports}
        type="single"
        variant="outline"
        size="sm"
        aria-label="Viewport"
        value={settings().viewport}
        onValueChange={(value) => {
          if (typeof value === "string" && value !== "") {
            props.api.set({ viewport: value === "desktop" ? "" : value });
          }
        }}
      >
        <For each={["desktop", "tablet", "phone"] as const}>
          {(id: keyof typeof VIEWPORT_ICONS) => {
            const Icon = VIEWPORT_ICONS[id];
            return (
              <ToggleGroupItem class={viewportItem} value={id} aria-label={`${id} width`}>
                <Icon />
              </ToggleGroupItem>
            );
          }}
        </For>
      </ToggleGroup>
      <Popover>
        <PopoverTrigger>
          <Button variant="ghost" size="icon" aria-label="Customize">
            <SlidersHorizontal />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" class={panel}>
          <Stack gap={4}>
            <PopoverHeader>
              <Inline class={titleRow}>
                <PopoverTitle>Customize</PopoverTitle>
                <Show when={props.api.hasCustom()}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onPress={() => props.api.reset()}
                    aria-label="Reset customizations"
                  >
                    <RotateCcw />
                    Reset
                  </Button>
                </Show>
              </Inline>
              <PopoverDescription>
                Every example follows these, and the frame does too.
              </PopoverDescription>
            </PopoverHeader>
            <Separator />
            <Field>
              <FieldLabel>Theme</FieldLabel>
              <Select
                value={settings().preset.id}
                onValueChange={(value) =>
                  props.api.set({ theme: value === "neutral" ? "" : value })
                }
              >
                <SelectTrigger class={wide} aria-label="Theme">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <For each={PRESET_GROUPS}>
                    {(group: (typeof PRESET_GROUPS)[number]) => (
                      <SelectGroup>
                        <SelectLabel>{group.label}</SelectLabel>
                        <For each={group.presets}>
                          {(preset: Preset) => (
                            <SelectItem value={preset.id}>{preset.label}</SelectItem>
                          )}
                        </For>
                      </SelectGroup>
                    )}
                  </For>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel>Density</FieldLabel>
              <SegmentedControl
                fullWidth
                size="sm"
                aria-label="Density"
                items={DENSITY_ITEMS}
                value={settings().density}
                onChange={(value) =>
                  props.api.set({ density: value === "comfortable" ? "" : value })
                }
              />
            </Field>
            <Field>
              <FieldLabel>Direction</FieldLabel>
              <SegmentedControl
                fullWidth
                size="sm"
                aria-label="Direction"
                items={DIRECTION_ITEMS}
                value={settings().dir}
                onChange={(value) => props.api.set({ dir: value === "ltr" ? "" : value })}
              />
            </Field>
            <Separator />
            <Field orientation="horizontal" class={contrastRow}>
              <FieldLabel for="gallery-contrast">High contrast</FieldLabel>
              <Switch
                id="gallery-contrast"
                checked={settings().contrast}
                onCheckedChange={(checked: boolean) =>
                  props.api.set({ contrast: checked ? "high" : "" })
                }
              />
            </Field>
          </Stack>
        </PopoverContent>
      </Popover>
      <ThemeToggle />
    </div>
  );
}

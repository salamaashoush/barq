import { type Accessor, For, Show, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { persisted } from "@barqjs/primitives/storage";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import { layout, space } from "../style/index.ts";
import type { CommandMenuAction } from "./command-menu.tsx";
import { SegmentedControl } from "./segmented-control.tsx";
import { SettingRow } from "./setting-row.tsx";

interface SettingCommon {
  label: string;
  description?: string;
  /** The heading it is listed under where settings are grouped: `Editor`, `Network`. */
  group?: string;
}

/** The palette's words for turning a switch on and off: "Show reference counts". */
export interface SwitchCommands {
  on: string;
  off: string;
}

/** A setting that is on or off. */
export interface SwitchSetting extends SettingCommon {
  type: "boolean";
  default: boolean;
  commands?: SwitchCommands;
}

export interface SettingOption<V extends string = string> {
  value: V;
  label: string;
}

/** A setting that is one of a few values. */
export interface ChoiceSetting<V extends string = string> extends SettingCommon {
  type: "choice";
  default: V;
  options: readonly SettingOption<V>[];
}

export type SettingSpec = SwitchSetting | ChoiceSetting;

export type SettingSpecs = Readonly<Record<string, SettingSpec>>;

/** Each setting's value: a switch's `boolean`, a choice's value. */
export type SettingValues<S extends SettingSpecs> = {
  readonly [K in keyof S]: S[K] extends ChoiceSetting<infer V> ? V : boolean;
};

export interface Settings<S extends SettingSpecs> {
  readonly specs: S;
  /** Every value, followed as it changes. */
  readonly values: Accessor<SettingValues<S>>;
  set<K extends keyof S & string>(key: K, value: SettingValues<S>[K]): void;
  /** Back to its default, or every setting to theirs. */
  reset(key?: keyof S & string): void;
  /**
   * A palette action per switch that turns it the other way, and one per
   * choice it is not on: for a `CommandMenu` group.
   */
  commands(): CommandMenuAction[];
}

function isValue(spec: SettingSpec, value: unknown): boolean {
  return spec.type === "boolean"
    ? typeof value === "boolean"
    : spec.options.some((option) => option.value === value);
}

/**
 * A reader's settings, kept in `localStorage` under `namespace` and the same
 * in every tab, with the palette's commands for them and `SettingsView` to
 * change them.
 *
 * ```ts
 * const settings = defineSettings("toy-playground", {
 *   references: {
 *     label: "Reference counts",
 *     type: "boolean",
 *     default: true,
 *     commands: { on: "Show reference counts", off: "Hide reference counts" },
 *   },
 *   target: {
 *     label: "Target",
 *     type: "choice",
 *     default: "web",
 *     options: [{ value: "web", label: "Web" }, { value: "node", label: "Node" }],
 *   },
 * });
 * settings.values().references; // true
 * ```
 *
 * Only what differs from its default is stored, so a default changed later
 * reaches every reader who never touched it, and a stored value the specs no
 * longer allow falls back to the default. Call it inside a component or a
 * root: it lives as long as its owner.
 */
export function defineSettings<const S extends SettingSpecs>(
  namespace: string,
  specs: S,
): Settings<S> {
  const [stored, setStored] = persisted<Readonly<Record<string, unknown>>>(
    `arc-settings:${namespace}`,
    {},
  );
  const keys = Object.keys(specs);
  // What the last `set` wrote, read until the signal shows it: a write is
  // only visible once the scheduler has flushed it, and two sets in one tick
  // must build on each other.
  let written: Readonly<Record<string, unknown>> | undefined;
  function held(): Readonly<Record<string, unknown>> {
    const now = stored();
    if (written !== undefined && now !== written) return written;
    written = undefined;
    return now;
  }

  function values(): SettingValues<S> {
    const held_ = held();
    const out: Record<string, unknown> = {};
    for (const key of keys) {
      const spec = specs[key] as SettingSpec;
      const value = held_[key];
      out[key] = value !== undefined && isValue(spec, value) ? value : spec.default;
    }
    return out as SettingValues<S>;
  }

  function set(key: string, value: unknown): void {
    const spec = specs[key];
    if (spec === undefined || !isValue(spec, value)) return;
    const next = { ...untrack(held) };
    if (value === spec.default) delete next[key];
    else next[key] = value;
    written = next;
    setStored(next);
  }

  return {
    specs,
    values,
    set,
    reset(key) {
      if (key === undefined) {
        written = {};
        setStored(written);
        return;
      }
      set(key, (specs[key] as SettingSpec).default);
    },
    commands() {
      const now = values() as Record<string, unknown>;
      return keys.flatMap((key): CommandMenuAction[] => {
        const spec = specs[key] as SettingSpec;
        if (spec.type === "boolean") {
          if (spec.commands === undefined) return [];
          const on = now[key] === true;
          return [
            { label: on ? spec.commands.off : spec.commands.on, onSelect: () => set(key, !on) },
          ];
        }
        return spec.options
          .filter((option) => option.value !== now[key])
          .map((option) => ({
            label: `${spec.label}: ${option.label}`,
            keywords: [spec.label],
            onSelect: () => set(key, option.value),
          }));
      });
    },
  } as Settings<S>;
}

export const settingsViewStyles = variants({
  slots: {
    root: arc(layout.column, layout.minZero, { paddingInline: space.x3 }),
    // A choice's segments go under its words, across the row, as an
    // editor's settings do: in a side bar there is no room beside them.
    choice: arc({ flexDirection: "column", alignItems: "stretch" }),
  },
});

type Slots = ReturnType<typeof settingsViewStyles>;

export interface SettingsViewProps<S extends SettingSpecs> extends Customisable<Slots> {
  settings: Settings<S>;
  /** Which settings, in order. @default every one, in the order they were defined */
  keys?: readonly (keyof S & string)[];
  id?: string;
}

/**
 * A row per setting on arc's `SettingRow`: a switch for one that is on or
 * off, segments for a choice. Each change is kept at once.
 *
 * ```tsx
 * <SettingsView settings={settings} />
 * ```
 */
export function SettingsView<S extends SettingSpecs>(props: SettingsViewProps<S>) {
  function cls(): Slots {
    return parts(settingsViewStyles(), props.classes);
  }
  function keys(): readonly string[] {
    return props.keys ?? Object.keys(props.settings.specs);
  }
  function value(key: string): unknown {
    return (props.settings.values() as Record<string, unknown>)[key];
  }
  function update(key: string, next: unknown): void {
    (props.settings.set as (key: string, value: unknown) => void)(key, next);
  }
  return (
    <div
      class={arc(cls().root, props.class, props.className)}
      id={props.id}
      data-slot="settings-view"
    >
      <For each={keys}>
        {(key: string) => {
          const spec = props.settings.specs[key] as SettingSpec;
          return (
            <Show
              when={spec.type === "choice"}
              fallback={
                <SettingRow
                  label={spec.label}
                  description={spec.description}
                  checked={value(key) === true}
                  onCheckedChange={(next) => update(key, next)}
                />
              }
            >
              <SettingRow
                label={spec.label}
                description={spec.description}
                classes={{ root: cls().choice }}
                control={(ids) => (
                  <SegmentedControl
                    size="sm"
                    fullWidth
                    aria-labelledby={ids.label}
                    aria-describedby={spec.description === undefined ? undefined : ids.description}
                    items={(spec as ChoiceSetting).options}
                    value={String(value(key))}
                    onChange={(next) => update(key, next)}
                  />
                )}
              />
            </Show>
          );
        }}
      </For>
    </div>
  );
}

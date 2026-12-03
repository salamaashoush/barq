import { For, Show, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Eye } from "@barqjs/lucide/icons/eye";
import { EyeOff } from "@barqjs/lucide/icons/eye-off";
import { FileUp } from "@barqjs/lucide/icons/file-up";
import { Plus } from "@barqjs/lucide/icons/plus";
import { Trash2 } from "@barqjs/lucide/icons/trash-2";
import { Button } from "@barqjs/ui/button";
import { Input } from "@barqjs/ui/input";
import { Textarea } from "@barqjs/ui/textarea";
import { tokens } from "@barqjs/ui/theme/tokens";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import {
  edge,
  fg,
  gap,
  layout,
  place,
  plainList,
  space,
  surface,
  tone,
  type,
} from "../style/index.ts";
import { IconButton } from "./icon-button.tsx";

export interface KeyValueEntry {
  id: string;
  key: string;
  value: string;
  secret?: boolean;
}

/**
 * Parses `.env`-style lines (`KEY=value`, `export KEY="value"`, ignoring blank
 * lines and `#` comments) into `KeyValueEntry[]`.
 */
export function parseEnvText(text: string): KeyValueEntry[] {
  const out: KeyValueEntry[] = [];
  let seq = 0;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const stripped = line.startsWith("export ") ? line.slice(7).trim() : line;
    const eq = stripped.indexOf("=");
    if (eq <= 0) continue;
    const key = stripped.slice(0, eq).trim();
    let val = stripped.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    }
    if (!key) continue;
    seq += 1;
    out.push({ id: `env-${String(Date.now())}-${String(seq)}`, key, value: val });
  }
  return out;
}

/** Formats entries into `.env` syntax. */
export function formatEnvText(entries: readonly KeyValueEntry[]): string {
  return entries
    .filter((e) => e.key.trim() !== "")
    .map((e) => {
      const needsQuote = /[\s#"']/.test(e.value);
      const encoded = needsQuote ? `"${e.value.replaceAll('"', '\\"')}"` : e.value;
      return `${e.key.trim()}=${encoded}`;
    })
    .join("\n");
}

export const keyValueEditorStyles = variants({
  slots: {
    root: arc(surface.card, layout.column, { overflow: "hidden" }),
    header: arc(
      surface.sunken,
      edge.bottom,
      layout.row,
      layout.between,
      layout.wrap,
      gap[2],
      place.paddedBar,
    ),
    title: arc(type.label),
    headerActions: arc(layout.row, layout.wrap, gap[2]),
    list: arc(plainList, layout.column),
    row: arc(place.paddedBar, layout.gridRow, gap[2], {
      gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.4fr) auto",
      "& + &": { borderBlockStart: `1px solid ${tokens.border}` },
    }),
    monoInput: arc(type.mono, type.xs),
    rowActions: arc(layout.row, layout.end, gap[1]),
    empty: arc(type.meta, place.paddedBar, { paddingBlock: space.x4 }),
    bulkPanel: arc(surface.sunken, edge.top, layout.column, gap[2], { padding: space.x4 }),
    bulkArea: arc(type.mono, type.xs, { minHeight: "6rem" }),
    warning: arc(tone.warning, fg.tone, type.xs, edge.top, place.paddedBar),
  },
  variants: {
    actionsTrack: {
      auto: {},
      single: {
        row: arc({ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.4fr) 2.25rem" }),
      },
      double: {
        row: arc({ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.4fr) 4.25rem" }),
      },
    },
  },
  defaults: { actionsTrack: "auto" },
});

export type KeyValueEditorSlots = ReturnType<typeof keyValueEditorStyles>;

export interface KeyValueEditorProps extends Customisable<KeyValueEditorSlots> {
  entries: readonly KeyValueEntry[];
  onChange: (entries: KeyValueEntry[]) => void;
  title?: string;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  /** Allow toggling secret masking on individual rows. @default true */
  allowSecrets?: boolean;
  /** Allow pasting multiline `.env` blocks to bulk-import rows. @default true */
  allowEnvPaste?: boolean;
  readOnly?: boolean;
  emptyText?: string;
  id?: string;
}

let rowCounter = 0;
function nextRowId(): string {
  rowCounter += 1;
  return `kv-${String(rowCounter)}`;
}

/**
 * Structured key-value editor for environment variables, HTTP headers, and
 * secret parameters. Supports per-row secret masking, duplicate-key detection,
 * and bulk `.env` paste import.
 */
export function KeyValueEditor(props: KeyValueEditorProps) {
  const [revealed, setRevealed] = createSignal<ReadonlySet<string>>(new Set(), {
    ownedWrite: true,
  });
  const [pasting, setPasting] = createSignal(false, { ownedWrite: true });
  const [envDraft, setEnvDraft] = createSignal("", { ownedWrite: true });

  function actionsTrack(): "auto" | "single" | "double" {
    if (props.allowSecrets === false) return "auto";
    if (props.readOnly === true) {
      return props.entries.some((entry) => entry.secret === true) ? "single" : "auto";
    }
    return "double";
  }

  function cls(): KeyValueEditorSlots {
    return parts(keyValueEditorStyles({ actionsTrack: actionsTrack() }), props.classes);
  }

  function duplicates(): string[] {
    const seen = new Set<string>();
    const dupes = new Set<string>();
    for (const entry of props.entries) {
      const k = entry.key.trim();
      if (!k) continue;
      if (seen.has(k)) dupes.add(k);
      else seen.add(k);
    }
    return [...dupes];
  }

  function addRow(): void {
    props.onChange([...props.entries, { id: nextRowId(), key: "", value: "" }]);
  }

  function updateRow(id: string, patch: Partial<KeyValueEntry>): void {
    props.onChange(
      props.entries.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
    );
  }

  function removeRow(id: string): void {
    props.onChange(props.entries.filter((entry) => entry.id !== id));
  }

  function toggleReveal(id: string): void {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function importEnv(): void {
    const parsed = parseEnvText(envDraft());
    if (parsed.length === 0) {
      setPasting(false);
      return;
    }
    const merged = new Map<string, KeyValueEntry>();
    for (const entry of props.entries) {
      if (entry.key.trim()) merged.set(entry.key.trim(), entry);
    }
    for (const incoming of parsed) {
      const existing = merged.get(incoming.key);
      merged.set(incoming.key, existing ? { ...existing, value: incoming.value } : incoming);
    }
    props.onChange([...merged.values()]);
    setEnvDraft("");
    setPasting(false);
  }

  return (
    <section
      id={props.id}
      class={arc(cls().root, props.class, props.className)}
      data-slot="key-value-editor"
    >
      <header class={cls().header}>
        <span class={cls().title}>{props.title ?? "Variables"}</span>
        <Show when={props.readOnly !== true}>
          <div class={cls().headerActions}>
            <Show when={props.allowEnvPaste !== false}>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onPress={() => setPasting((prev) => !prev)}
              >
                <FileUp aria-hidden="true" />
                {pasting() ? "Cancel import" : "Paste .env"}
              </Button>
            </Show>
            <Button type="button" size="sm" variant="outline" onPress={addRow}>
              <Plus aria-hidden="true" />
              Add row
            </Button>
          </div>
        </Show>
      </header>

      <Show when={pasting()}>
        <div class={cls().bulkPanel} data-slot="key-value-bulk">
          <Textarea
            class={cls().bulkArea}
            aria-label="Paste .env lines"
            placeholder={"DATABASE_URL=postgres://...\nAPI_KEY=secret_value"}
            value={envDraft()}
            onInput={(e: Event) => setEnvDraft((e.currentTarget as HTMLTextAreaElement).value)}
          />
          <div class={cls().headerActions}>
            <Button type="button" size="sm" disabled={!envDraft().trim()} onPress={importEnv}>
              Import variables
            </Button>
          </div>
        </div>
      </Show>

      <Show
        when={props.entries.length > 0}
        fallback={<p class={cls().empty}>{props.emptyText ?? "No entries added yet."}</p>}
      >
        <ul class={cls().list} aria-label={props.title ?? "Variables"}>
          <For each={props.entries}>
            {(entry) => {
              function isMasked(): boolean {
                return entry.secret === true && !revealed().has(entry.id);
              }
              return (
                <li class={cls().row} data-slot="key-value-row">
                  <Input
                    class={cls().monoInput}
                    aria-label="Key"
                    placeholder={props.keyPlaceholder ?? "KEY"}
                    readOnly={props.readOnly}
                    value={entry.key}
                    onInput={(e: Event) =>
                      updateRow(entry.id, { key: (e.currentTarget as HTMLInputElement).value })
                    }
                  />
                  <Input
                    class={cls().monoInput}
                    aria-label={`Value for ${entry.key || "row"}`}
                    type={isMasked() ? "password" : "text"}
                    placeholder={props.valuePlaceholder ?? "value"}
                    readOnly={props.readOnly}
                    value={entry.value}
                    onInput={(e: Event) =>
                      updateRow(entry.id, { value: (e.currentTarget as HTMLInputElement).value })
                    }
                  />
                  <div class={cls().rowActions}>
                    <Show when={props.allowSecrets !== false && entry.secret === true}>
                      <IconButton
                        size="sm"
                        variant="ghost"
                        label={isMasked() ? `Reveal ${entry.key}` : `Hide ${entry.key}`}
                        onPress={() => toggleReveal(entry.id)}
                      >
                        <Show when={isMasked()} fallback={<EyeOff />}>
                          <Eye />
                        </Show>
                      </IconButton>
                    </Show>
                    <Show when={props.readOnly !== true}>
                      <IconButton
                        size="sm"
                        variant="ghost"
                        label={`Remove ${entry.key || "row"}`}
                        onPress={() => removeRow(entry.id)}
                      >
                        <Trash2 />
                      </IconButton>
                    </Show>
                  </div>
                </li>
              );
            }}
          </For>
        </ul>
      </Show>

      <Show when={duplicates().length > 0}>
        <p class={cls().warning} role="alert">
          {`Duplicate keys: ${duplicates().join(", ")}`}
        </p>
      </Show>
    </section>
  );
}

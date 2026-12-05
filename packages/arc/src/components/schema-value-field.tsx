import { type Child, For, Show, children, createUniqueId, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ArrowDown } from "@barqjs/lucide/icons/arrow-down";
import { ArrowUp } from "@barqjs/lucide/icons/arrow-up";
import { Plus } from "@barqjs/lucide/icons/plus";
import { X } from "@barqjs/lucide/icons/x";
import { Button } from "@barqjs/ui/button";
import { FieldError, FieldLabel } from "@barqjs/ui/field";
import { Input } from "@barqjs/ui/input";
import { NativeSelect, NativeSelectOption } from "@barqjs/ui/native-select";
import { Switch } from "@barqjs/ui/switch";
import { Textarea } from "@barqjs/ui/textarea";

import { arcLayer as arc } from "../layer.ts";
import {
  type ArcFieldProps,
  type FieldSlots,
  type FieldValueProps,
  Frame,
  bindField,
  fieldStyles,
} from "../lib/field.tsx";
import { type Customisable, parts } from "../lib/parts.ts";
import { edge, fg, gap, layout, rounded, space, type } from "../style/index.ts";
import { IconButton } from "./icon-button.tsx";
import { type JsonSchema, jsonSchemaTypeLabel } from "./json-schema.tsx";
import { type ArcMessages, useArcMessages } from "./messages.ts";
import { SegmentedControl } from "./segmented-control.tsx";
import * as english from "./english.ts";

const WORDS = {
  schemaAddField: english.schemaAddField,
  schemaAddItem: english.schemaAddItem,
  schemaItem: english.schemaItem,
  schemaMoveDown: english.schemaMoveDown,
  schemaMoveUp: english.schemaMoveUp,
  schemaNoItems: english.schemaNoItems,
  schemaRemove: english.schemaRemove,
  schemaRemoveField: english.schemaRemoveField,
};

/**
 * A value a schema describes, as a form holds it: an object's fields, a
 * list's items, a switch's `boolean`, and every other leaf as the text typed,
 * numbers included, so no float rounds them before the caller reads them.
 */
export type SchemaValue = string | boolean | null | readonly SchemaValue[] | SchemaFields;

/** An object's fields, by name. */
export interface SchemaFields {
  readonly [field: string]: SchemaValue;
}

export const schemaValueFieldStyles = variants({
  slots: {
    body: arc(layout.column, gap[2]),
    group: arc(layout.column, gap[2], edge.start, { paddingInlineStart: space.x3 }),
    head: arc(layout.row, gap[1.5], layout.minZero),
    name: arc(type.mono, type.sm),
    kind: arc(type.mono, type.meta, fg.muted),
    leaf: arc(layout.column, gap[1]),
    line: arc(layout.row, gap[1], { alignItems: "center" }),
    grow: arc(layout.grow, layout.minZero),
    mono: arc(type.mono),
    item: arc(layout.row, gap[1], rounded.sm, { alignItems: "flex-start" }),
    actions: arc(layout.row, gap[0.5], layout.noShrink),
    empty: arc(type.meta, fg.muted),
    error: arc(type.meta, fg.danger),
  },
});

type Slots = ReturnType<typeof schemaValueFieldStyles> & FieldSlots;

export interface SchemaValueFieldProps
  extends Omit<ArcFieldProps, "classes">, FieldValueProps<SchemaValue>, Customisable<Slots> {
  /** What the value is: `type`, an object's `properties` and `required`, a list's `items`, `enum`, `format`. */
  schema: JsonSchema;
  /** Messages for the value's parts, by path: `amount`, `keys.0`. */
  partErrors?: Readonly<Record<string, string>>;
}

function typesOf(schema: JsonSchema): string[] {
  if (Array.isArray(schema.type)) return [...(schema.type as readonly string[])];
  return typeof schema.type === "string" ? [schema.type] : [];
}

function kindOf(schema: JsonSchema): string {
  return typesOf(schema).find((t) => t !== "null") ?? "";
}

function isObject(value: SchemaValue | undefined): value is SchemaFields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The value a schema starts from: its default, else an empty one of its shape. */
export function schemaValueDefault(schema: JsonSchema): SchemaValue {
  if (schema.default !== undefined) return toValue(schema.default);
  const kind = kindOf(schema);
  if (kind === "object" && schema.properties !== undefined) {
    const required = new Set(schema.required ?? []);
    return Object.fromEntries(
      Object.entries(schema.properties)
        .filter(([name]) => required.has(name))
        .map(([name, inner]) => [name, schemaValueDefault(inner)]),
    );
  }
  if (kind === "array") {
    return Array.from({ length: schema.minItems ?? 0 }, (_, i) =>
      schemaValueDefault(schemaItemAt(schema, i)),
    );
  }
  if (kind === "boolean") return false;
  if (schema.enum !== undefined && schema.enum.length > 0) return String(schema.enum[0]);
  return "";
}

/** The schema of a list's item at `index`: its `prefixItems` position, else `items`. */
export function schemaItemAt(schema: JsonSchema, index: number): JsonSchema {
  const at = schema.prefixItems?.[index];
  if (at !== undefined) return at;
  return typeof schema.items === "object" ? schema.items : {};
}

/** How many items a list may hold. */
export interface SchemaItemCount {
  min: number;
  max: number;
}

/** How many items a list may hold, from `minItems`, `maxItems` and a closed tuple's length. */
export function schemaItemCount(schema: JsonSchema): SchemaItemCount {
  const closed = schema.items === false ? (schema.prefixItems?.length ?? 0) : Infinity;
  return { min: schema.minItems ?? 0, max: Math.min(schema.maxItems ?? Infinity, closed) };
}

function toValue(raw: unknown): SchemaValue {
  if (raw === null || typeof raw === "boolean" || typeof raw === "string") return raw;
  if (typeof raw === "number" || typeof raw === "bigint") return String(raw);
  if (Array.isArray(raw)) return raw.map(toValue);
  if (typeof raw === "object") {
    return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, toValue(v)]));
  }
  return "";
}

interface PartProps {
  schema: JsonSchema;
  value: SchemaValue | undefined;
  /** Field names and indexes from the root. */
  path: readonly (string | number)[];
  label: string;
  base: string;
  disabled: boolean;
  errors: Readonly<Record<string, string>>;
  classes: Slots;
  messages: Pick<
    ArcMessages,
    | "schemaAddField"
    | "schemaAddItem"
    | "schemaItem"
    | "schemaMoveDown"
    | "schemaMoveUp"
    | "schemaNoItems"
    | "schemaRemove"
    | "schemaRemoveField"
  >;
  onChange: (value: SchemaValue) => void;
  /** Buttons at the part's end, a list item's own. */
  actions?: Child;
  /** The root's: named by the field's own label, so it draws no head of its own. */
  labelledBy?: string;
}

const FIELD = "input, textarea, select";

function key(path: readonly (string | number)[]): string {
  return path.map(String).join(".");
}

function idOf(base: string, path: readonly (string | number)[]): string {
  return `${base}-${path.map((step) => String(step).replace(/[^\w-]/g, "_")).join("-")}`;
}

interface Shared {
  id: () => string;
  error: () => string | undefined;
  head: (labelId?: string) => Child;
  problem: () => Child;
}

/** What every part draws the same way: its id, its head and its error. */
function shared(props: PartProps): Shared {
  function id(): string {
    return idOf(props.base, props.path);
  }
  function error(): string | undefined {
    return props.errors[key(props.path)];
  }
  function head(labelId?: string): Child {
    return (
      <span class={props.classes.head} data-slot="schema-value-head">
        <FieldLabel
          id={labelId}
          for={labelId === undefined ? id() : undefined}
          class={props.classes.name}
        >
          {props.label}
        </FieldLabel>
        <span class={props.classes.kind}>{jsonSchemaTypeLabel(props.schema)}</span>
      </span>
    );
  }
  function problem(): Child {
    return (
      <Show when={error()}>
        {(message) => (
          <FieldError
            class={props.classes.error}
            id={`${id()}-error`}
            errors={[{ message: message() }]}
          />
        )}
      </Show>
    );
  }
  return { id, error, head, problem };
}

function Part(props: PartProps) {
  function kind(): string {
    return kindOf(props.schema);
  }
  return (
    <>
      {kind() === "object" && props.schema.properties !== undefined ? (
        <ObjectPart {...props} />
      ) : kind() === "array" ? (
        <ListPart {...props} />
      ) : (
        <LeafPart {...props} />
      )}
    </>
  );
}

function ObjectPart(props: PartProps) {
  const { id, head, problem } = shared(props);
  const labelId = `${id()}-label`;
  function fields(): [string, JsonSchema][] {
    return Object.entries(props.schema.properties ?? {});
  }
  function required(): Set<string> {
    return new Set(props.schema.required ?? []);
  }
  function held(): SchemaFields {
    return isObject(props.value) ? props.value : {};
  }
  function set(name: string, next: SchemaValue | undefined): void {
    const copy: Record<string, SchemaValue> = { ...untrack(held) };
    if (next === undefined) delete copy[name];
    else copy[name] = next;
    props.onChange(copy);
  }
  return (
    <div
      class={props.labelledBy === undefined ? props.classes.group : props.classes.body}
      id={id()}
      tabIndex={-1}
      role="group"
      aria-labelledby={props.labelledBy ?? labelId}
      data-slot="schema-value-object"
    >
      <Show when={props.labelledBy === undefined}>
        <span class={props.classes.line}>
          {head(labelId)}
          <span class={props.classes.grow} />
          {props.actions}
        </span>
      </Show>
      {problem()}
      <For each={fields()}>
        {([name, inner]) => (
          <Show
            when={required().has(name) || name in held()}
            fallback={
              <span class={props.classes.line}>
                <Button
                  size="sm"
                  variant="ghost"
                  isDisabled={props.disabled}
                  onPress={() => set(name, schemaValueDefault(inner))}
                >
                  <Plus aria-hidden="true" />
                  {props.messages.schemaAddField(name)}
                </Button>
              </span>
            }
          >
            <Part
              schema={inner}
              value={held()[name]}
              path={[...props.path, name]}
              label={name}
              base={props.base}
              disabled={props.disabled}
              errors={props.errors}
              classes={props.classes}
              messages={props.messages}
              onChange={(next) => set(name, next)}
              actions={
                required().has(name) ? undefined : (
                  <IconButton
                    label={props.messages.schemaRemoveField(name)}
                    size="sm"
                    variant="ghost"
                    isDisabled={props.disabled}
                    onPress={() => set(name, undefined)}
                  >
                    <X />
                  </IconButton>
                )
              }
            />
          </Show>
        )}
      </For>
    </div>
  );
}

function ListPart(props: PartProps) {
  const { id, head, problem } = shared(props);
  const labelId = `${id()}-label`;
  function items(): readonly SchemaValue[] {
    return Array.isArray(props.value) ? props.value : [];
  }
  function count(): SchemaItemCount {
    return schemaItemCount(props.schema);
  }
  /** Positions before this one are a tuple's: each has its own type, so none moves. */
  function fixed(): number {
    return props.schema.prefixItems?.length ?? 0;
  }
  /** A tuple's position goes only from the end, so the ones after it keep their types. */
  function removable(i: number): boolean {
    return items().length > count().min && (i >= fixed() || i === items().length - 1);
  }
  function movable(i: number): boolean {
    return i >= fixed() && items().length - fixed() > 1;
  }
  function put(next: SchemaValue[]): void {
    props.onChange(next);
  }
  function move(from: number, to: number): void {
    const next = [...untrack(items)];
    const [moved] = next.splice(from, 1);
    if (moved === undefined) return;
    next.splice(to, 0, moved);
    put(next);
    // Focus follows the moved item: its same button, or the other way
    // once it reaches an end and that button is disabled.
    const at = idOf(props.base, [...props.path, to]);
    const [same, other] = to < from ? ["up", "down"] : ["down", "up"];
    queueMicrotask(() => {
      const button = document.getElementById(`${at}-${same}`);
      if (button !== null && !button.hasAttribute("disabled")) button.focus();
      else document.getElementById(`${at}-${other}`)?.focus();
    });
  }
  return (
    <div
      class={props.labelledBy === undefined ? props.classes.group : props.classes.body}
      id={id()}
      tabIndex={-1}
      role="group"
      aria-labelledby={props.labelledBy ?? labelId}
      data-slot="schema-value-list"
    >
      <Show when={props.labelledBy === undefined}>
        <span class={props.classes.line}>
          {head(labelId)}
          <span class={props.classes.grow} />
          {props.actions}
        </span>
      </Show>
      {problem()}
      <Show when={items().length === 0}>
        <span class={props.classes.empty}>{props.messages.schemaNoItems}</span>
      </Show>
      <For each={items().map((_, i) => i)}>
        {(i) => {
          function label(): string {
            return props.messages.schemaItem(i + 1);
          }
          function at(): string {
            return idOf(props.base, [...props.path, i]);
          }
          return (
            <Part
              schema={schemaItemAt(props.schema, i)}
              value={items()[i]}
              path={[...props.path, i]}
              label={label()}
              base={props.base}
              disabled={props.disabled}
              errors={props.errors}
              classes={props.classes}
              messages={props.messages}
              onChange={(next) => {
                const copy = [...untrack(items)];
                copy[i] = next;
                put(copy);
              }}
              actions={
                <Show when={movable(i) || removable(i)}>
                  <span class={props.classes.actions}>
                    <Show when={movable(i)}>
                      <IconButton
                        id={`${at()}-up`}
                        label={props.messages.schemaMoveUp(label())}
                        size="sm"
                        variant="ghost"
                        isDisabled={props.disabled || i === fixed()}
                        onPress={() => move(i, i - 1)}
                      >
                        <ArrowUp />
                      </IconButton>
                      <IconButton
                        id={`${at()}-down`}
                        label={props.messages.schemaMoveDown(label())}
                        size="sm"
                        variant="ghost"
                        isDisabled={props.disabled || i === items().length - 1}
                        onPress={() => move(i, i + 1)}
                      >
                        <ArrowDown />
                      </IconButton>
                    </Show>
                    <Show when={removable(i)}>
                      <IconButton
                        label={props.messages.schemaRemove(label())}
                        size="sm"
                        variant="ghost"
                        isDisabled={props.disabled}
                        onPress={() => put(untrack(items).filter((_, j) => j !== i))}
                      >
                        <X />
                      </IconButton>
                    </Show>
                  </span>
                </Show>
              }
            />
          );
        }}
      </For>
      <Show when={items().length < count().max}>
        <span class={props.classes.line}>
          <Button
            size="sm"
            variant="ghost"
            isDisabled={props.disabled}
            onPress={() => {
              const added = untrack(items).length;
              put([...untrack(items), schemaValueDefault(schemaItemAt(props.schema, added))]);
              // Focus goes to the new item: its first field, or the item's group.
              queueMicrotask(() => {
                const item = document.getElementById(idOf(props.base, [...props.path, added]));
                const field = item?.matches(FIELD) === true ? item : item?.querySelector(FIELD);
                ((field ?? item) as HTMLElement | null | undefined)?.focus();
              });
            }}
          >
            <Plus aria-hidden="true" />
            {props.messages.schemaAddItem}
          </Button>
        </span>
      </Show>
    </div>
  );
}

function LeafPart(props: PartProps) {
  function kind(): string {
    return kindOf(props.schema);
  }
  const { id, error, head, problem } = shared(props);
  function text(): string {
    return typeof props.value === "string" ? props.value : "";
  }
  function described(): string | undefined {
    return error() === undefined ? undefined : `${id()}-error`;
  }
  function options(): string[] {
    return (props.schema.enum ?? []).map(String);
  }
  function control(): Child {
    if (kind() === "boolean") {
      return (
        <Switch
          id={id()}
          aria-labelledby={props.labelledBy}
          isSelected={props.value === true}
          isDisabled={props.disabled}
          aria-describedby={described()}
          onChange={(on: boolean) => props.onChange(on)}
        />
      );
    }
    if (options().length > 0 && options().length <= 4) {
      return (
        <SegmentedControl
          id={id()}
          size="sm"
          aria-labelledby={props.labelledBy ?? `${id()}-label`}
          aria-describedby={described()}
          isDisabled={props.disabled}
          isInvalid={error() !== undefined}
          items={options().map((value) => ({ value, label: value }))}
          value={text()}
          onChange={(next) => props.onChange(next)}
        />
      );
    }
    if (options().length > 0) {
      return (
        <NativeSelect
          id={id()}
          aria-labelledby={props.labelledBy}
          value={text()}
          disabled={props.disabled}
          aria-invalid={error() === undefined ? undefined : true}
          aria-describedby={described()}
          onChange={(event: Event) =>
            props.onChange((event.currentTarget as HTMLSelectElement).value)
          }
        >
          <For each={options()}>
            {(option) => <NativeSelectOption value={option}>{option}</NativeSelectOption>}
          </For>
        </NativeSelect>
      );
    }
    if (kind() === "") {
      return (
        <Textarea
          id={id()}
          aria-labelledby={props.labelledBy}
          class={props.classes.mono}
          rows={2}
          spellCheck={false}
          value={text()}
          disabled={props.disabled}
          aria-invalid={error() === undefined ? undefined : true}
          aria-describedby={described()}
          onInput={(event: Event) =>
            props.onChange((event.currentTarget as HTMLTextAreaElement).value)
          }
        />
      );
    }
    const numeric = kind() === "integer" || kind() === "number";
    return (
      <Input
        id={id()}
        aria-labelledby={props.labelledBy}
        class={numeric || props.schema.format === "date-time" ? props.classes.mono : undefined}
        inputMode={kind() === "integer" ? "numeric" : kind() === "number" ? "decimal" : undefined}
        spellCheck={numeric ? false : undefined}
        placeholder={props.schema.format === "date-time" ? "2024-01-01T00:00:00Z" : undefined}
        value={text()}
        disabled={props.disabled}
        aria-invalid={error() === undefined ? undefined : true}
        aria-describedby={described()}
        onInput={(event: Event) => props.onChange((event.currentTarget as HTMLInputElement).value)}
      />
    );
  }
  function labelled(): boolean {
    return kind() === "boolean" || options().length === 0;
  }
  return (
    <div class={props.classes.leaf} data-slot="schema-value-leaf">
      <Show when={props.labelledBy === undefined}>
        <span class={props.classes.line}>
          {labelled() ? head() : head(`${id()}-label`)}
          <span class={props.classes.grow} />
          {props.actions}
        </span>
      </Show>
      {control()}
      {problem()}
    </div>
  );
}

/**
 * A value built field by field from a schema: an object's fields in order,
 * an optional one added and removed, a list's items added, removed and moved,
 * a choice of a few as segments, a switch for a `boolean`, and a leaf of no
 * known type as text to be read by whoever reads the value.
 *
 * ```tsx
 * <SchemaValueField
 *   label="Account"
 *   schema={{
 *     type: "object",
 *     properties: { name: { type: "string" }, keys: { type: "array", items: { type: "string" } } },
 *     required: ["name", "keys"],
 *   }}
 *   onChange={setAccount}
 * />
 * ```
 *
 * Numbers are held as the text typed, so `0.1` stays `0.1` until the caller
 * converts it. `partErrors` marks a part by its path, `keys.0`, as a server
 * names what it refused.
 */
export function SchemaValueField(props: SchemaValueFieldProps) {
  const description = children(() => props.description);
  const messages = useArcMessages(WORDS);
  const of = bindField<SchemaValue>(props, schemaValueDefault(untrack(() => props.schema)));
  const base = createUniqueId();
  function cls(): Slots {
    return parts({ ...fieldStyles(), ...schemaValueFieldStyles() }, props.classes);
  }
  return (
    <Frame
      of={of}
      label={props.label}
      description={props.description}
      field={props}
      labelledById
      slot="schema-value-field"
    >
      <div
        class={cls().body}
        data-slot="schema-value-body"
        aria-describedby={of.describedBy(!description.isEmpty())}
      >
        <Part
          schema={props.schema}
          value={of.value()}
          path={[]}
          label=""
          labelledBy={of.ids.label}
          base={base}
          disabled={props.isDisabled === true}
          errors={props.partErrors ?? {}}
          classes={cls()}
          messages={messages()}
          onChange={(next) => of.change(next)}
        />
      </div>
    </Frame>
  );
}

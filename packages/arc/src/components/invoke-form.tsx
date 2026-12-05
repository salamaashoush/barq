import { type Child, For, Show, createSignal, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { History } from "@barqjs/lucide/icons/history";
import { ref as makeRef } from "@barqjs/primitives/refs";
import { persisted } from "@barqjs/primitives/storage";
import { Button } from "@barqjs/ui/button";

import { arcLayer as arc } from "../layer.ts";
import { Given } from "../lib/given.tsx";
import { type Customisable, parts } from "../lib/parts.ts";
import { edge, fg, gap, layout, panel, space, truncate, type } from "../style/index.ts";
import { ActionMenu } from "./action-menu.tsx";
import type { MenuAction } from "./action-menu.tsx";
import { InlineAlert } from "./alert.tsx";
import { type DescriptionItem, DescriptionList } from "./description-list.tsx";
import { IconButton } from "./icon-button.tsx";
import { type JsonSchema, jsonSchemaTypeLabel } from "./json-schema.tsx";
import { type ArcMessages, useArcMessages } from "./messages.ts";
import {
  type SchemaFields,
  type SchemaValue,
  SchemaValueField,
  schemaItemAt,
  schemaItemCount,
  schemaValueDefault,
} from "./schema-value-field.tsx";
import { SplitButton } from "./split-button.tsx";
import { StatusIcon } from "./status-icon.tsx";
import type { InspectedValue } from "./inspected.ts";
import { ValueInspector } from "./value-inspector.tsx";
import * as english from "./english.ts";

const WORDS = {
  invokeRead: english.invokeRead,
  invokeWrite: english.invokeWrite,
  invokeConstructor: english.invokeConstructor,
  invokeOptions: english.invokeOptions,
  invokeWriteAs: english.invokeWriteAs,
  invokeBuild: english.invokeBuild,
  invokeFill: english.invokeFill,
  invokeInferred: english.invokeInferred,
  invokeAny: english.invokeAny,
  invokeWholeNumber: english.invokeWholeNumber,
  invokeNumber: english.invokeNumber,
  invokeTime: english.invokeTime,
  invokeAtLeast: english.invokeAtLeast,
  invokeAtMost: english.invokeAtMost,
  invokeAbove: english.invokeAbove,
  invokeBelow: english.invokeBelow,
  invokeShortest: english.invokeShortest,
  invokeLongest: english.invokeLongest,
  invokePattern: english.invokePattern,
  invokeFewestItems: english.invokeFewestItems,
  invokeMostItems: english.invokeMostItems,
  invokeOtherModes: english.invokeOtherModes,
  invokeFailed: english.invokeFailed,
  invokeShowEntry: english.invokeShowEntry,
  invokeResult: english.invokeResult,
  schemaAny: english.schemaAny,
  schemaArrayOf: english.schemaArrayOf,
  schemaTupleOf: english.schemaTupleOf,
  schemaDefault: english.schemaDefault,
  schemaDeprecated: english.schemaDeprecated,
  schemaEither: english.schemaEither,
  schemaMapOf: english.schemaMapOf,
  schemaOneOf: english.schemaOneOf,
  schemaOneOfSeveral: english.schemaOneOfSeveral,
  schemaOrNull: english.schemaOrNull,
  schemaRequired: english.schemaRequired,
  schemaShowProperties: english.schemaShowProperties,
  schemaShowShapes: english.schemaShowShapes,
  schemaVariant: english.schemaVariant,
  schemaVariantsIntro: english.schemaVariantsIntro,
};

/** A parameter of something callable, and the schema its value is built from. */
export interface CallableParam {
  name: string;
  schema: JsonSchema;
  /** The type as the language writes it: `decimal`, `object{account}`. @default the schema's */
  type?: string;
  /** The type was inferred rather than declared. */
  inferred?: boolean;
  doc?: string;
}

/** A function, a circuit, a constructor: what a form calls. */
export interface CallableSignature {
  id: string;
  name: string;
  /** A read changes nothing; a write and a constructor do, and are told apart from it. */
  kind: "read" | "write" | "constructor";
  params: readonly CallableParam[];
  /** What it returns, as the language writes it. */
  returns?: string;
  doc?: string;
}

/** A way to run a call: read it, simulate it, send it. */
export interface InvokeMode {
  id: string;
  label: string;
  icon?: Child;
  /** `primary` fills the button, kept for the one action that changes state. @default "default" */
  tone?: "default" | "primary";
  /** Said beside the button while this mode is the one it runs: "Simulated cleanly". */
  note?: string;
}

/** An argument as the form holds it: built from its schema, or written as code. */
export type InvokeArgument = { value: SchemaValue } | { raw: string };

/** The arguments of a call, by parameter name. */
export type InvokeArguments = Readonly<Record<string, InvokeArgument>>;

/** The language a field written as code is in. */
export interface InvokeRaw {
  /** As a menu says it: "a Pact expression". */
  label: string;
}

/** What the last call came to, and the mode it ran in. */
interface Done {
  mode: InvokeMode;
  outcome: InvokeOutcome;
}

/** A value to fill a parameter with: the current account, a key. */
export interface InvokeSource {
  label: string;
  value: SchemaValue;
}

/** What a call came to. */
export interface InvokeOutcome {
  ok: boolean;
  /** "Read", "Sent, in block 12". @default the mode's label */
  title?: string;
  value?: InspectedValue;
  error?: string;
  /** What it cost, after the title: "1,234 gas". */
  cost?: string;
  facts?: readonly DescriptionItem[];
  /** What was refused in the arguments, by path: `amount`, `guard.keys.0`. */
  errors?: Readonly<Record<string, string>>;
  /** The run log entry it made, which "Show in the run log" opens. */
  entry?: string;
  /** The domain's own part of the result: events, a trace. */
  detail?: Child;
}

export const invokeFormStyles = variants({
  slots: {
    root: arc(layout.column, gap[3], panel.padded),
    head: arc(layout.row, gap[2], layout.minZero),
    name: arc(type.mono, type.sm, { fontWeight: "var(--font-weight-semibold)" }),
    // What kind of call it is, as a word after the name: a fact about the
    // function, not a state to flag with a badge.
    kind: arc(type.meta, layout.noShrink),
    doc: arc(type.meta, fg.muted, truncate, layout.minZero, layout.grow),
    actions: arc(layout.row, gap[0.5], layout.noShrink, layout.pushEnd),
    params: arc(layout.column, gap[2]),
    param: arc(layout.row, gap[1], { alignItems: "flex-start" }),
    field: arc(layout.grow, layout.minZero),
    label: arc(layout.column, layout.minZero, { alignItems: "flex-start" }),
    paramName: arc(type.mono, truncate, { maxWidth: "100%" }),
    paramType: arc(type.mono, type.meta, fg.muted, truncate, { maxWidth: "100%" }),
    run: arc(layout.row, gap[2]),
    note: arc(type.meta, fg.muted),
    result: arc(layout.column, gap[2], edge.top, { paddingBlockStart: space.x3 }),
    resultHead: arc(layout.row, gap[1.5]),
    resultTitle: arc(type.sm, { fontWeight: "var(--font-weight-medium)" }),
    cost: arc(type.meta, type.numeric, fg.muted),
  },
});

type Slots = ReturnType<typeof invokeFormStyles>;

export interface InvokeFormProps extends Customisable<Slots> {
  signature: CallableSignature;
  /** The ways to run it: the first is the button's, the rest wait behind its arrow. */
  modes: readonly InvokeMode[];
  invoke: (mode: string, args: InvokeArguments) => Promise<InvokeOutcome>;
  /** Values a parameter can be filled with, offered in its menu. */
  sources?: (param: CallableParam) => readonly InvokeSource[];
  /** Any field can be written as code instead, for a value no schema says. */
  raw?: InvokeRaw;
  /** Before the button: signers, capabilities, gas, witnesses. */
  extras?: Child;
  /** At the head's end: Watch, Show in the code. */
  actions?: Child;
  /** The arguments to start from: a run filled again. */
  initial?: InvokeArguments;
  /** A storage key: the last arguments of each signature are kept under it and filled again. */
  history?: string;
  /** Each change to the arguments, for what depends on them. */
  onArgumentsChange?: (args: InvokeArguments) => void;
  onShowEntry?: (entry: string) => void;
}

type Words = Pick<ArcMessages, keyof typeof WORDS>;

function typesOf(schema: JsonSchema): string[] {
  if (Array.isArray(schema.type)) return [...(schema.type as readonly string[])];
  return typeof schema.type === "string" ? [schema.type] : [];
}

const INTEGER = /^-?\d+$/;
const NUMBER = /^-?\d+(\.\d+)?$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const DECIMAL = /^([+-]?)(\d+)(?:\.(\d*))?(?:e([+-]?\d+))?$/i;

/** A decimal held exactly, `units` over ten to the `scale`, so no float rounds a bound or a value. */
interface Exact {
  units: bigint;
  scale: number;
}

function exact(text: string): Exact | undefined {
  const match = DECIMAL.exec(text);
  if (match === null) return undefined;
  const [, sign = "", whole = "", fraction = "", exponent = "0"] = match;
  let units = BigInt(`${sign}${whole}${fraction}`);
  let scale = fraction.length - Number(exponent);
  if (scale < 0) {
    units *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { units, scale };
}

/** A schema's bound: a `number` as the shortest text that reads back as it, a `bigint` as it is. */
function boundOf(bound: number | bigint | undefined): Exact | undefined {
  if (typeof bound === "bigint") return { units: bound, scale: 0 };
  return typeof bound === "number" && Number.isFinite(bound) ? exact(String(bound)) : undefined;
}

function compare(a: Exact, b: Exact): number {
  const scale = Math.max(a.scale, b.scale);
  const left = a.units * 10n ** BigInt(scale - a.scale);
  const right = b.units * 10n ** BigInt(scale - b.scale);
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Every digit and no exponent, as a person writes the number. */
function written(value: Exact): string {
  const negative = value.units < 0n;
  const digits = (negative ? -value.units : value.units).toString().padStart(value.scale + 1, "0");
  const whole = digits.slice(0, digits.length - value.scale);
  const fraction = digits.slice(digits.length - value.scale).replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${fraction === "" ? "" : `.${fraction}`}`;
}

function outOfRange(schema: JsonSchema, value: Exact, words: Words): string | undefined {
  const least = boundOf(schema.minimum);
  if (least !== undefined && compare(value, least) < 0) return words.invokeAtLeast(written(least));
  const above = boundOf(schema.exclusiveMinimum);
  if (above !== undefined && compare(value, above) <= 0) return words.invokeAbove(written(above));
  const most = boundOf(schema.maximum);
  if (most !== undefined && compare(value, most) > 0) return words.invokeAtMost(written(most));
  const below = boundOf(schema.exclusiveMaximum);
  if (below !== undefined && compare(value, below) >= 0) return words.invokeBelow(written(below));
  return undefined;
}

/** A pattern the browser cannot compile checks nothing, rather than refusing every call. */
function patternOf(source: string): RegExp | undefined {
  try {
    return new RegExp(source, "u");
  } catch {
    return undefined;
  }
}

function textProblem(schema: JsonSchema, text: string, words: Words): string | undefined {
  const length = Array.from(text).length;
  if (schema.minLength !== undefined && length < schema.minLength) {
    return words.invokeShortest(schema.minLength);
  }
  if (schema.maxLength !== undefined && length > schema.maxLength) {
    return words.invokeLongest(schema.maxLength);
  }
  if (schema.pattern !== undefined && patternOf(schema.pattern)?.test(text) === false) {
    return words.invokePattern(schema.pattern);
  }
  return undefined;
}

/**
 * What is wrong with a value as its schema reads it, by path from it. A
 * number or a time left empty is the caller's to judge; text is checked as
 * it is, since empty text is a value.
 */
function problems(
  schema: JsonSchema,
  value: SchemaValue | undefined,
  path: string,
  words: Words,
  out: Record<string, string>,
): void {
  const kinds = typesOf(schema);
  if (typeof value === "string") {
    const text = value.trim();
    let problem: string | undefined;
    if (kinds.includes("integer") || kinds.includes("number")) {
      if (text === "") return;
      const integer = kinds.includes("integer");
      const shaped = exact(text);
      if (integer && !INTEGER.test(text)) problem = words.invokeWholeNumber;
      else if (!integer && !NUMBER.test(text)) problem = words.invokeNumber;
      else if (shaped !== undefined) problem = outOfRange(schema, shaped, words);
    } else if (schema.format === "date-time") {
      if (text !== "" && !TIME.test(text)) problem = words.invokeTime;
    } else {
      problem = textProblem(schema, value, words);
    }
    if (problem !== undefined) out[path] = problem;
    return;
  }
  if (Array.isArray(value)) {
    const items: readonly SchemaValue[] = value;
    const count = schemaItemCount(schema);
    if (items.length < count.min) out[path] = words.invokeFewestItems(count.min);
    else if (items.length > count.max) out[path] = words.invokeMostItems(count.max);
    items.forEach((item, i) =>
      problems(
        schemaItemAt(schema, i),
        item,
        path === "" ? String(i) : `${path}.${String(i)}`,
        words,
        out,
      ),
    );
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [name, inner] of Object.entries(schema.properties ?? {})) {
      problems(
        inner,
        (value as SchemaFields)[name],
        path === "" ? name : `${path}.${name}`,
        words,
        out,
      );
    }
  }
}

function startingArguments(
  props: InvokeFormProps,
  kept: InvokeArguments | undefined,
): Record<string, InvokeArgument> {
  const from = props.initial ?? kept;
  return Object.fromEntries(
    props.signature.params.map((param) => [
      param.name,
      from?.[param.name] ?? { value: schemaValueDefault(param.schema) },
    ]),
  );
}

/** Kept arguments as storage holds them, by signature. */
type Kept = Readonly<Record<string, InvokeArguments>>;

/**
 * A call of one function, its fields built from each parameter's schema:
 * numbers held as typed and checked before they go, objects and lists
 * field by field, any field written as code instead, and values offered
 * from `sources`. The modes run it (Read, or Simulate then Send, told apart
 * by their look), and what it came to shows under it as a value.
 *
 * ```tsx
 * <InvokeForm
 *   signature={{ id: "coin.transfer", name: "transfer", kind: "write", params }}
 *   modes={[{ id: "send", label: "Send", tone: "primary" }, { id: "read", label: "Read" }]}
 *   invoke={(mode, args) => chain.call(mode, args)}
 *   raw={{ label: "a Pact expression" }}
 * />
 * ```
 *
 * Enter in a field runs the button's mode. `extras` sit before the button
 * for what a call needs besides its arguments: signers, gas, witnesses.
 */
export function InvokeForm(props: InvokeFormProps) {
  const messages = useArcMessages(WORDS);
  const storage =
    props.history === undefined ? undefined : persisted<Kept>(`arc-invoke:${props.history}`, {});
  const [args, setArgs] = createSignal<Record<string, InvokeArgument>>(
    startingArguments(
      props,
      untrack(() => storage?.[0]()[props.signature.id]),
    ),
  );
  const [checked, setChecked] = createSignal<Readonly<Record<string, string>>>({});
  const [busy, setBusy] = createSignal(false);
  const [outcome, setOutcome] = createSignal<Done | undefined>();
  const form = makeRef<HTMLFormElement>();
  function cls(): Slots {
    return parts(invokeFormStyles(), props.classes);
  }

  function put(name: string, next: InvokeArgument): void {
    const all = { ...untrack(args), [name]: next };
    setArgs(all);
    setChecked({});
    props.onArgumentsChange?.(all);
  }

  function errors(): Readonly<Record<string, string>> {
    return { ...outcome()?.outcome.errors, ...checked() };
  }

  /** A parameter's own messages, by path from it. */
  function errorsOf(name: string): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [path, message] of Object.entries(errors())) {
      if (path === name) out[""] = message;
      else if (path.startsWith(`${name}.`)) out[path.slice(name.length + 1)] = message;
    }
    return out;
  }

  async function run(mode: InvokeMode): Promise<void> {
    const words = untrack(messages);
    const found: Record<string, string> = {};
    for (const param of props.signature.params) {
      const arg = untrack(args)[param.name];
      if (arg === undefined || "raw" in arg) continue;
      const own: Record<string, string> = {};
      problems(param.schema, arg.value, "", words, own);
      for (const [path, message] of Object.entries(own)) {
        found[path === "" ? param.name : `${param.name}.${path}`] = message;
      }
    }
    setChecked(found);
    if (Object.keys(found).length > 0) {
      queueMicrotask(() => form()?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const given = untrack(args);
    if (storage !== undefined) {
      const [kept, setKept] = storage;
      setKept({ ...untrack(kept), [props.signature.id]: given });
    }
    setBusy(true);
    try {
      setOutcome({ mode, outcome: await props.invoke(mode.id, given) });
    } catch (error) {
      setOutcome({
        mode,
        outcome: { ok: false, error: error instanceof Error ? error.message : String(error) },
      });
    } finally {
      setBusy(false);
    }
  }

  function primary(): InvokeMode | undefined {
    return props.modes[0];
  }

  function kindLabel(): string {
    const words = messages();
    return props.signature.kind === "read"
      ? words.invokeRead
      : props.signature.kind === "write"
        ? words.invokeWrite
        : words.invokeConstructor;
  }

  function typeText(param: CallableParam): string {
    return (
      param.type ??
      (param.schema.type === undefined
        ? messages().invokeAny
        : jsonSchemaTypeLabel(param.schema, undefined, messages()))
    );
  }

  function menu(param: CallableParam): MenuAction[] {
    const words = messages();
    const arg = args()[param.name];
    const raw = arg !== undefined && "raw" in arg;
    const out: MenuAction[] = (props.sources?.(param) ?? []).map((source, i) => ({
      id: `source-${String(i)}`,
      label: words.invokeFill(source.label),
      onAction: () => put(param.name, { value: source.value }),
    }));
    const language = props.raw;
    if (language !== undefined) {
      out.push({
        id: "raw",
        label: raw ? words.invokeBuild : words.invokeWriteAs(language.label),
        onAction: () =>
          put(param.name, raw ? { value: schemaValueDefault(param.schema) } : { raw: "" }),
      });
    }
    return out;
  }

  function label(param: CallableParam): Child {
    const c = cls();
    const text = typeText(param);
    return (
      <span
        class={c.label}
        title={param.inferred === true ? messages().invokeInferred(text) : text}
      >
        <span class={c.paramName}>{param.name}</span>
        <span class={c.paramType}>{text}</span>
      </span>
    );
  }

  function field(param: CallableParam): Child {
    const c = cls();
    function arg(): InvokeArgument | undefined {
      return args()[param.name];
    }
    function raw(): string | undefined {
      const now = arg();
      return now !== undefined && "raw" in now ? now.raw : undefined;
    }
    function built(): SchemaValue {
      const now = arg();
      return now !== undefined && "value" in now ? now.value : null;
    }
    return (
      <div class={c.param} data-slot="invoke-form-param">
        <div class={c.field}>
          <Show
            when={raw() === undefined}
            fallback={
              <SchemaValueField
                label={label(param)}
                labelPlacement="start"
                description={param.doc}
                schema={{}}
                value={raw() ?? ""}
                onChange={(next) => put(param.name, { raw: typeof next === "string" ? next : "" })}
                errorMessage={errorsOf(param.name)[""]}
              />
            }
          >
            <SchemaValueField
              label={label(param)}
              labelPlacement="start"
              description={param.doc}
              schema={param.schema}
              value={built()}
              onChange={(next) => put(param.name, { value: next })}
              partErrors={errorsOf(param.name)}
            />
          </Show>
        </div>
        <Show when={menu(param).length > 0}>
          <ActionMenu
            label={messages().invokeOptions(param.name)}
            size="sm"
            actions={menu(param)}
          />
        </Show>
      </div>
    );
  }

  return (
    <form
      ref={form.set}
      class={arc(cls().root, props.class, props.className)}
      data-slot="invoke-form"
      data-kind={props.signature.kind}
      aria-label={props.signature.name}
      onSubmit={(event: SubmitEvent) => {
        event.preventDefault();
        const mode = primary();
        if (mode !== undefined && !untrack(busy)) void run(mode);
      }}
    >
      <div class={cls().head} data-slot="invoke-form-head">
        <span class={cls().name}>{props.signature.name}</span>
        <span class={cls().kind} data-slot="invoke-form-kind">
          {kindLabel()}
        </span>
        <span class={cls().doc} title={props.signature.doc}>
          {props.signature.doc ?? ""}
        </span>
        <Given part={props.actions}>
          {(actions) => <span class={cls().actions}>{actions()}</span>}
        </Given>
      </div>
      <Show when={props.signature.params.length > 0}>
        <div class={cls().params} data-slot="invoke-form-params">
          <For each={props.signature.params}>{(param: CallableParam) => field(param)}</For>
        </div>
      </Show>
      {props.extras}
      <div class={cls().run} data-slot="invoke-form-run">
        <Show when={primary()}>
          {(mode: () => InvokeMode) => (
            <Show
              when={props.modes.length > 1}
              fallback={
                <Button
                  type="submit"
                  size="sm"
                  variant={mode().tone === "primary" ? "default" : "secondary"}
                  isPending={busy()}
                  isDisabled={busy()}
                >
                  {mode().icon}
                  {mode().label}
                </Button>
              }
            >
              <SplitButton
                type="submit"
                size="sm"
                variant={mode().tone === "primary" ? "default" : "secondary"}
                icon={mode().icon}
                isPending={busy()}
                isDisabled={busy()}
                menuLabel={messages().invokeOtherModes}
                actions={props.modes.slice(1).map((other) => ({
                  id: other.id,
                  label: other.label,
                  onAction: () => void run(other),
                }))}
              >
                {mode().label}
              </SplitButton>
            </Show>
          )}
        </Show>
        <Show when={primary()?.note}>
          {(note: () => string) => <span class={cls().note}>{note()}</span>}
        </Show>
      </div>
      <Show when={outcome()}>
        {(done: () => Done) => (
          <InvokeResult
            mode={done().mode}
            outcome={done().outcome}
            classes={cls()}
            words={messages()}
            onShowEntry={props.onShowEntry}
          />
        )}
      </Show>
    </form>
  );
}

interface InvokeResultProps {
  mode: InvokeMode;
  outcome: InvokeOutcome;
  classes: Slots;
  words: Words;
  onShowEntry?: (entry: string) => void;
}

function InvokeResult(props: InvokeResultProps) {
  function title(): string {
    const said = props.outcome.title ?? props.mode.label;
    return props.outcome.ok ? said : props.words.invokeFailed(said);
  }
  return (
    <section
      class={props.classes.result}
      data-slot="invoke-form-result"
      aria-label={props.words.invokeResult}
      aria-live="polite"
    >
      <div class={props.classes.resultHead}>
        <StatusIcon kind={props.outcome.ok ? "success" : "failure"} label={title()} />
        <span class={props.classes.resultTitle}>{title()}</span>
        <Show when={props.outcome.cost}>
          {(cost: () => string) => <span class={props.classes.cost}>{cost()}</span>}
        </Show>
        <Show when={props.outcome.entry !== undefined && props.onShowEntry !== undefined}>
          <IconButton
            label={props.words.invokeShowEntry}
            size="sm"
            variant="ghost"
            onPress={() => props.onShowEntry?.(props.outcome.entry ?? "")}
          >
            <History />
          </IconButton>
        </Show>
      </div>
      <Show when={props.outcome.error}>
        {(error: () => string) => <InlineAlert tone="danger">{error()}</InlineAlert>}
      </Show>
      <Show when={props.outcome.value}>
        {(value: () => InspectedValue) => (
          <ValueInspector aria-label={props.words.invokeResult} value={value()} />
        )}
      </Show>
      {props.outcome.detail}
      <Show when={(props.outcome.facts?.length ?? 0) > 0}>
        <DescriptionList
          aria-label={props.words.invokeResult}
          density="compact"
          items={props.outcome.facts ?? []}
        />
      </Show>
    </section>
  );
}

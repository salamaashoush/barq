import {
  type Accessor,
  type Child,
  Show,
  createMemo,
  createUniqueId,
  hasContext,
  untrack,
} from "@barqjs/core";
import { variants } from "@barqjs/css";
import { controllable } from "@barqjs/aria/utils";
import { type AnyFieldApi, type AnyFormApi, createFormHookContexts } from "@barqjs/form";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel } from "@barqjs/ui/field";

import { arcLayer as arc } from "../layer.ts";
import { gap, layout, truncate, type } from "../style/index.ts";
import { Given } from "./given.tsx";
import { type Customisable, parts } from "./parts.ts";

export const {
  fieldContext: arcFieldContext,
  formContext: arcFormContext,
  useFieldContext: useArcField,
  useFormContext: useArcFormContext,
} = createFormHookContexts();

/** One message, from a validator's string or a schema's issue. */
function messageOf(error: unknown): string | undefined {
  if (typeof error === "string") return error === "" ? undefined : error;
  if (error !== null && typeof error === "object" && "message" in error) {
    const message = error.message;
    return typeof message === "string" && message !== "" ? message : undefined;
  }
  return undefined;
}

export function messagesOf(errors: readonly unknown[]): string[] {
  const found: string[] = [];
  for (const error of errors) {
    const message = messageOf(error);
    if (message !== undefined && !found.includes(message)) found.push(message);
  }
  return found;
}

export const fieldStyles = variants({
  slots: {
    root: arc({}),
    label: arc({}),
    content: arc(gap[1.5]),
    description: arc({}),
    error: arc({}),
    control: arc({}),
  },
});

export type FieldSlots = ReturnType<typeof fieldStyles>;

/**
 * A field with its label in a column at the start and its control, line and
 * error in a column after it: a dense form read as a property sheet. Fields
 * beside each other line up when they share `--arc-field-label-width`.
 */
export const labelBesideStyle = arc(layout.baselineGrid, gap[1], {
  gridTemplateColumns: "var(--arc-field-label-width, 8rem) minmax(0, 1fr)",
  "& > *": { gridColumn: "2", width: "auto", minWidth: "0px" },
  // A control's empty anchors and live regions take no row, so the label
  // lines up with the control itself.
  "& > span:empty, & > div:empty": { display: "contents" },
});

const labelBesideLabel = arc(type.meta, truncate, { gridColumn: "1", gridRow: "1" });

/** The labels and messages every field takes. */
export interface ArcFieldProps extends Customisable<FieldSlots> {
  label: Child;
  /** `start` puts the label in a column beside the control, for a dense form. @default "above" */
  labelPlacement?: "above" | "start";
  description?: Child;
  isDisabled?: boolean;
  isRequired?: boolean;
}

/**
 * The value side of a field that also stands alone. Inside `form.AppField`
 * with none of these given, the field is the form's; given any of `value`,
 * `defaultValue` or `onChange`, it is the caller's.
 */
export interface FieldValueProps<T> {
  value?: T;
  defaultValue?: T;
  onChange?: (value: T) => void;
  onBlur?: () => void;
  /** Submitted under this name by a plain `<form>`. */
  name?: string;
  /** Shown under the control, and marks it invalid. */
  errorMessage?: string | readonly string[];
  isInvalid?: boolean;
}

export interface WiringIds {
  control: string;
  label: string;
  description: string;
  error: string;
}

/** What the frame reads of a field, whatever its value. */
export interface Wiring {
  ids: WiringIds;
  errors: () => string[];
  isInvalid: () => boolean;
  describedBy: (hasDescription: boolean) => string | undefined;
}

/** A field's wiring and its value, from a form or from the caller. */
export interface Binding<T> extends Wiring {
  value: () => T;
  change: (value: T) => void;
  blur: () => void;
  name: () => string | undefined;
}

/** A caller's `errorMessage` as the list the frame shows. */
export function errorsOf(given: string | readonly string[] | undefined): string[] {
  if (given === undefined) return [];
  return (typeof given === "string" ? [given] : [...given]).filter((one) => one !== "");
}

/** Ids for a field's parts, and the describedby that names its description and its error. */
export function fieldWiring(errors: () => string[], isInvalid: () => boolean): Wiring {
  const id = createUniqueId();
  const ids = {
    control: `${id}-control`,
    label: `${id}-label`,
    description: `${id}-description`,
    error: `${id}-error`,
  };
  function describedBy(hasDescription: boolean): string | undefined {
    const pieces = [hasDescription ? ids.description : "", isInvalid() ? ids.error : ""];
    const joined = pieces.filter((part) => part !== "").join(" ");
    return joined === "" ? undefined : joined;
  }
  return { ids, errors, isInvalid, describedBy };
}

/**
 * A field's wiring with errors of the control's own before the form's or
 * the caller's: a tag it refused, a number too short to dial.
 */
export function withOwnErrors(of: Wiring, own: () => string[]): Wiring {
  function errors(): string[] {
    return [...own(), ...of.errors()];
  }
  function isInvalid(): boolean {
    return own().length > 0 || of.isInvalid();
  }
  return {
    ids: of.ids,
    errors,
    isInvalid,
    describedBy: (hasDescription: boolean): string | undefined => {
      const ids = [hasDescription ? of.ids.description : "", isInvalid() ? of.ids.error : ""];
      const joined = ids.filter((id) => id !== "").join(" ");
      return joined === "" ? undefined : joined;
    },
  };
}

/** A server or previous submit error on a value clears once the reader edits it. */
function retireStaleErrors(api: AnyFieldApi): void {
  const errorMap = api.state.meta.errorMap;
  if (errorMap.onServer !== undefined || errorMap.onSubmit !== undefined) {
    api.setMeta((meta) => ({
      ...meta,
      errorMap: { ...meta.errorMap, onServer: undefined, onSubmit: undefined },
    }));
  }
  const form = api.form as AnyFormApi;
  if (form.state.errorMap.onServer !== undefined || form.state.errorMap.onSubmit !== undefined) {
    form.setErrorMap({ onServer: undefined, onSubmit: undefined } as never);
  }
}

export interface FieldBinding<T> {
  field: ReturnType<typeof useArcField<T>>;
}

/** The form's array field behind a binding, when the binding is the form's. */
export function arrayFieldOf<T>(of: Binding<T>): Accessor<AnyFieldApi> | undefined {
  return "field" in of ? (of as Binding<T> & FieldBinding<T>).field : undefined;
}

/**
 * The wiring one form field needs: its ids, whether it is showing an error,
 * and the change and blur that also retire an error the server sent for it.
 */
export function formControl<T>(): Binding<T> & FieldBinding<T> {
  const field = useArcField<T>();
  const errors = createMemo((): string[] => messagesOf(field().state.meta.errors));
  function isInvalid(): boolean {
    return field().state.meta.isTouched && errors().length > 0;
  }
  return {
    ...fieldWiring(errors, isInvalid),
    field,
    value: () => field().state.value,
    change: (value: T): void => {
      const api = untrack(field);
      api.handleChange(value);
      retireStaleErrors(api);
    },
    blur: () => untrack(field).handleBlur(),
    name: () => field().name,
  };
}

/**
 * A field's binding: the form's when it is rendered by `form.AppField` and
 * given no value of its own, the caller's otherwise, held by the field when
 * the caller gives only a `defaultValue`.
 */
export function bindField<T>(props: FieldValueProps<T>, empty: T): Binding<T> {
  const own =
    props.value !== undefined || props.defaultValue !== undefined || props.onChange !== undefined;
  if (!own && hasContext(arcFieldContext)) return formControl<T>();
  const [value, setValue] = controllable<T>(
    () => props.value,
    () => props.defaultValue ?? empty,
    (next) => props.onChange?.(next),
  );
  function errors(): string[] {
    return errorsOf(props.errorMessage);
  }
  function isInvalid(): boolean {
    return props.isInvalid === true || errors().length > 0;
  }
  return {
    ...fieldWiring(errors, isInvalid),
    value,
    change: (next: T) => setValue(next),
    blur: () => props.onBlur?.(),
    name: () => props.name,
  };
}

/**
 * Whether the form has been submitted at least once, so a rule the field
 * keeps itself shows on a field nobody touched.
 */
export function useSubmitted(own: Binding<unknown>): () => boolean {
  if (!("field" in own)) return () => false;
  const form = useArcFormContext();
  return form.useSelector((state) => state.submissionAttempts > 0);
}

export interface FrameProps {
  of: Wiring;
  /** The field's own props, for its class and its parts' classes. */
  field: ArcFieldProps;
  label: Child;
  description?: Child;
  /** Beside the control rather than over it: a switch, a checkbox. */
  inline?: boolean;
  /** The control is named from the label's id: a group of segments has nothing for `<label for>`. */
  labelledById?: boolean;
  /** Renames the root's slot, for a field that is a component of its own. */
  slot?: string;
  children?: Child;
}

/** `<Field>` with the label, the description and the error wired to the control's ids. */
export function Frame(props: FrameProps) {
  const of = props.of;
  function cls(): FieldSlots {
    return parts(fieldStyles(), props.field.classes);
  }
  function error() {
    return (
      <FieldError
        class={cls().error}
        id={of.ids.error}
        errors={of.isInvalid() ? of.errors().map((message) => ({ message })) : []}
      />
    );
  }
  function description() {
    return (
      <Given part={props.description}>
        {(content) => (
          <FieldDescription class={cls().description} id={of.ids.description}>
            {content()}
          </FieldDescription>
        )}
      </Given>
    );
  }
  return (
    <Field
      class={arc(
        cls().root,
        props.inline !== true && props.field.labelPlacement === "start"
          ? labelBesideStyle
          : undefined,
        props.field.class,
        props.field.className,
      )}
      orientation={props.inline === true ? "horizontal" : "vertical"}
      data-label-placement={props.field.labelPlacement ?? "above"}
      isInvalid={of.isInvalid()}
      data-slot={props.slot ?? "arc-field"}
    >
      <Show
        when={props.inline === true}
        fallback={
          <>
            <FieldLabel
              class={arc(
                cls().label,
                props.field.labelPlacement === "start" ? labelBesideLabel : undefined,
              )}
              id={of.ids.label}
              for={props.labelledById === true ? undefined : of.ids.control}
            >
              {props.label}
            </FieldLabel>
            {props.children}
            {description()}
            {error()}
          </>
        }
      >
        {props.children}
        <FieldContent class={cls().content}>
          <FieldLabel class={cls().label} id={of.ids.label} for={of.ids.control}>
            {props.label}
          </FieldLabel>
          {description()}
          {error()}
        </FieldContent>
      </Show>
    </Field>
  );
}

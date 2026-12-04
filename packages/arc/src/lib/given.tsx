import { type Child, type ChildrenReturn, Show, children } from "@barqjs/core";

export interface GivenProps {
  /** A part the caller passed: JSX, text, or nothing. */
  part: Child;
  /** What to draw around it, only while it draws something. */
  children: (part: ChildrenReturn) => Child;
}

/**
 * Draws its children around `part` only while the part draws something.
 *
 * A part written conditionally, `footer={busy ? undefined : <Button />}`,
 * reaches a component as one Block either way, so `props.footer !==
 * undefined` is always true and the wrapper drew an empty strip. The part is
 * resolved here, where it is drawn, so it is built under the dialog, sheet or
 * popover around this spot and reads their context. Whether it draws is
 * answered without building it, so a server-rendered wrapper hydrates in
 * order.
 *
 * ```tsx
 * <Given part={props.footer}>{(footer) => <SheetFooter>{footer()}</SheetFooter>}</Given>
 * ```
 */
export function Given(props: GivenProps) {
  const part = children(() => props.part);
  return <Show when={!part.isEmpty()}>{props.children(part)}</Show>;
}

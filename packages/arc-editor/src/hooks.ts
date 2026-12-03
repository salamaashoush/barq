import { type Accessor, createSignal, onCleanup } from "@barqjs/core";
import { useLexicalEditor } from "@barqjs/lexical";
import { COMMAND_PRIORITY_LOW, type LexicalCommand, type LexicalEditor } from "lexical";

/** Returns the active Lexical editor when mounted inside a `LexicalComposer`, or `null` outside one. */
export function maybeLexicalEditor(): LexicalEditor | null {
  try {
    return useLexicalEditor();
  } catch {
    return null;
  }
}

/**
 * A signal Lexical's listeners write: they run synchronously wherever an
 * update commits, outside any scope or inside a ref, so it is declared as one
 * an owned scope may write.
 */
export function editorSignal<T>(initial: T): [Accessor<T>, (next: T) => void] {
  const [value, setValue] = createSignal<T>(initial as Exclude<T, Function>, { ownedWrite: true });
  return [value, (next) => setValue(() => next)];
}

/** Runs `register` for the owner this is called under, and undoes it with it. */
export function useRegistration(register: () => () => void): void {
  onCleanup(register());
}

/** Opens a dialog on a command, for an extension whose insert asks first. */
export function useDialogCommand(
  command: LexicalCommand<void>,
): [() => boolean, (open: boolean) => void] {
  const editor = useLexicalEditor();
  const [open, setOpen] = createSignal(false, { ownedWrite: true });
  useRegistration(() =>
    editor.registerCommand(
      command,
      () => {
        setOpen(true);
        return true;
      },
      COMMAND_PRIORITY_LOW,
    ),
  );
  return [open, setOpen];
}

/**
 * A field a block draws inside the document hears its own `input` events:
 * Lexical stops each at its root, before barq's delegated `onInput` would.
 */
export function ownInput(
  handler: (element: HTMLInputElement) => void,
): (element: HTMLInputElement) => void {
  return (element) => element.addEventListener("input", () => handler(element));
}

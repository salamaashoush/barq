import { type CommandMenuAction, useArcMessages, useCommands } from "@barqjs/arc";
import * as english from "@barqjs/arc/english";
import type * as monaco from "monaco-editor";

const WORDS = {
  editorCommands: english.editorCommands,
  formatDocument: english.formatDocument,
  renameSymbol: english.renameSymbol,
  goToDefinition: english.goToDefinition,
  peekReferences: english.peekReferences,
  goToSymbolInFile: english.goToSymbolInFile,
};

type Words = typeof WORDS;

/** One of Monaco's own actions, the palette's words for it, and its keys. */
interface EditorAction {
  action: string;
  label: keyof Words;
  keys: string;
}

const ACTIONS: readonly EditorAction[] = [
  { action: "editor.action.formatDocument", label: "formatDocument", keys: "shift+alt+f" },
  { action: "editor.action.rename", label: "renameSymbol", keys: "f2" },
  { action: "editor.action.revealDefinition", label: "goToDefinition", keys: "f12" },
  { action: "editor.action.referenceSearch.trigger", label: "peekReferences", keys: "shift+f12" },
  { action: "editor.action.quickOutline", label: "goToSymbolInFile", keys: "mod+shift+o" },
];

/**
 * The code editor in front's commands in the palette, under Editor, with
 * their keys, VS Code's: Format document (Shift+Alt+F), Rename symbol (F2),
 * Go to definition (F12), Peek references (Shift+F12) and Go to symbol in
 * file (Mod+Shift+O), for as long as the calling component lives. Mod+S is
 * left to the app's own save.
 *
 * ```tsx
 * editorCommands(() => editors.get(docs.active() ?? ""));
 * ```
 *
 * Each runs Monaco's own action in that editor, focusing it first, so it
 * does what the editor's keys and context menu do; with no editor in front
 * they are shown disabled. Whether the language can answer is the
 * editor's to say once focused, as its own keys would find.
 * Inside the editor Monaco answers Shift+Alt+F, F2, F12 and Shift+F12
 * itself. Mod+Shift+O, once a palette with `bindKeys` binds it, is the
 * page's there too (`commandKeys`) and runs the same action.
 */
export function editorCommands(editor: () => monaco.editor.ICodeEditor | undefined): void {
  const messages = useArcMessages(WORDS);
  useCommands(() => {
    const current = editor();
    const words = messages();
    return [
      {
        heading: words.editorCommands,
        actions: ACTIONS.map(({ action, label, keys }): CommandMenuAction => ({
          label: words[label],
          keys,
          disabled: (current?.getAction(action) ?? null) === null,
          onSelect: () => {
            const target = editor();
            if (target === undefined) return;
            target.focus();
            void target.getAction(action)?.run();
          },
        })),
      },
    ];
  });
}

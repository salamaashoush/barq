# @barqjs/arc-editor

Lexical rich text editor, block-based page editor, SSR document renderer, Word (`.docx`) import, extensible block/media architecture, and optional Yjs collaboration for `@barqjs/arc`.

Built on `@barqjs/lexical`, documents use a single portable Lexical JSON representation across the editor, read-only renderer, and server. Apps that do not edit rich text carry none of Lexical, and Yjs only loads when `@barqjs/arc-editor/collaboration` is imported.

## Installation

```bash
bun add @barqjs/arc-editor
# or
npm install @barqjs/arc-editor
```

### Peer Dependencies

```bash
bun add @barqjs/arc @barqjs/arc-code @barqjs/aria @barqjs/core @barqjs/css @barqjs/lexical @barqjs/lucide @barqjs/primitives @barqjs/server @barqjs/ui @barqjs/web
```

Optional peer dependency for `@barqjs/arc-editor/collaboration`:

```bash
bun add yjs
```

> Note: Compact chat and comment composers (`ChatComposer`, `MessageEditor`, `RichCommentComposer`, and `EmojiShortcuts`) live in `@barqjs/arc-chat` and build on `@barqjs/arc-editor`'s `chatPreset` and `commentPreset`.

## Quick Start

```tsx
import { createSignal } from "@barqjs/core";
import {
  MentionTypeahead,
  RichTextEditor,
  RichTextRenderer,
  SlashCommandMenu,
  type DocumentValue,
} from "@barqjs/arc-editor";

export function TaskDescription(props: { initialMarkdown: string }) {
  const [draft, setDraft] = createSignal<DocumentValue | undefined>(undefined);

  return (
    <div>
      <RichTextEditor
        label="Description"
        defaultMarkdown={props.initialMarkdown}
        onChange={setDraft}
        maxLength={5000}
      >
        <MentionTypeahead source={(query) => [{ id: "1", label: `Match: ${query}` }]} />
        <SlashCommandMenu />
      </RichTextEditor>

      {draft() && <RichTextRenderer value={draft()} size="sm" />}
    </div>
  );
}
```

## Components & Capabilities

### Core Editors & Renderer

- **`RichTextEditor`**: Full rich text editor with an adaptive toolbar (collapsing groups into a More menu as space narrows), floating selection toolbar (`FloatingFormatToolbar`), link popover (`Mod+K` / `LinkEditor`), live markdown shortcuts, syntax-highlighted code blocks with line numbers and language picker, interactive tables (`TableSizePicker`, `TableControls`, draggable/keyboard-resizable column widths), drag/drop/paste image uploads, embeds, character counter (`maxLength`), autosave (`useEditorAutosave`), per-block RTL/LTR text direction, validation (`validate`), and SSR-matched first paint.
- **`BlockEditor`**: Notion-style page editor with a block-level `+` searchable/grouped picker, drag/touch grip handle, block actions (`Turn into`, `Duplicate`, `Move up/down`, `Delete`), keyboard reordering (`Mod+Shift+Arrow` / `Alt+Shift+Arrow`), block context menu (`Mod+/`), and per-block placeholders.
- **`RichTextRenderer` & `EditorDocument`**: Read-only document renderer using Lexical's headless editor under Arc's `Prose` styling—renders stored JSON or markdown cleanly on the server and hydrates without loading editor chrome. Supports `headingOffset`, `renderMention`, and `linkHref`.
- **`MentionTypeahead` & `SlashCommandMenu`**: `@` mention search (sync or debounced async with abort signals) and `/` slash command menu built on `editorCommands`.

### Built-in Document Blocks & Extensions

`documentPreset` (the default for `RichTextEditor` and `BlockEditor`) includes:

- **Structure & Layout**: Callouts (`calloutExtension`, `> [!tone]` markdown), multi-column layouts (`columnsExtension`, 2–4 columns), collapsible toggles (`toggleExtension`, `<details>`), tabbed/stepped/timeline/flip-card/choice panels (`panelsExtension`, `PanelsView`), shared reusable blocks (`sharedBlockExtension`), page breaks (`PageBreakBlock`), and footnotes (`footnoteExtension`, `Mod+Alt+F`, Pandoc `^[note]`).
- **Media & Files**: Pictures (`imageExtension`, 4 sizes, alignment, alt-text warnings, captions, credits/licences, focus points, numbered `PictureLabelsEditor`), galleries & before/after comparisons (`picturesExtension`), file attachments (`fileExtension`, `FileViewer`, `storedFilesExtension`), audio/video recordings with timed captions/transcripts (`recordingExtension`, `TextTracksEditor`, WebVTT helpers), embeds across 14 default providers (`embedExtension`, `DEFAULT_EMBED_PROVIDERS`), and media library search (`mediaLibraryExtension`, `provideEditorMedia`).
- **Formatting, Tools & Imports**: Superscript/subscript, text colour & highlight (`formattingExtension`, `TextColourMenu`, `TextSizeMenu`), in-place table controls (`TableControls`), code block tools & runnable code slots (`codeToolsExtension`, `codeRunExtension`), find & replace with Arabic diacritic folding (`findExtension`, `FindPanel`, `Mod+F`), document word count/reading time/outline/focus mode (`documentStatusExtension`, `DocumentStatus`), markdown dialog (`markdownDialogExtension`, `MarkdownDialog`), smart paste rules (`pasteExtension`), and lazy-loaded Word `.docx` import (`wordImportExtension`, `wordToHtml`, `ommlToLatex`).
- **Technical & Academic Blocks**: LaTeX math (`mathExtension`), inline data charts (`chartExtension`, `pasteIntoChart`), mathematical function graphs (`graphExtension`), drawing slots (`drawingExtension`), glossary definitions (`glossaryExtension`), and bibliography/citations (`bibliographyExtension`).

### Custom Blocks, Extensions & Headless Conversion

Every built-in feature uses the public `defineBlock` and `defineEditorExtension` APIs. Customize presets with `customizeExtensions(documentPreset, { remove, add })` and pass the same `preset` and `extensions` to `RichTextEditor`, `BlockEditor`, `RichTextRenderer`, and the headless converters (`markdownToDocument`, `documentToMarkdown`, `documentToText`, `htmlToDocument`, `createDocumentEditor`):

```tsx
import {
  $insertBlock,
  BlockEditor,
  type Block,
  customizeExtensions,
  defineBlock,
  defineEditorExtension,
  documentPreset,
} from "@barqjs/arc-editor";
import { Status } from "@barqjs/arc";

const Decision: Block<{ text: string; status: "proposed" | "accepted" }> = defineBlock({
  type: "acme-decision",
  label: "Decision",
  defaultData: () => ({ text: "", status: "proposed" }),
  component: (props) => (
    <div>
      <Status tone={props.data.status === "accepted" ? "success" : "neutral"}>
        {props.data.status}
      </Status>
      <span>{props.data.text}</span>
    </div>
  ),
});

const decisions = defineEditorExtension({
  name: "acme/decisions",
  dependencies: [Decision],
  keys: [{ keys: "Mod+Alt+D", run: () => void $insertBlock(Decision.$create()) }],
});

export function NotesEditor() {
  return (
    <BlockEditor
      label="Notes"
      preset={customizeExtensions(documentPreset, { remove: ["arc/table"] })}
      extensions={[decisions]}
    />
  );
}
```

### Real-Time Collaboration (`@barqjs/arc-editor/collaboration`)

Mount `EditorCollaboration` inside a `collaborative` `RichTextEditor` or `BlockEditor`. Collaborator cursors automatically adopt deterministic Arc tones derived from each username (`collaboratorTone`):

```tsx
import type { Provider } from "@lexical/yjs";
import type { Doc } from "yjs";
import { RichTextEditor } from "@barqjs/arc-editor";
import { EditorCollaboration } from "@barqjs/arc-editor/collaboration";

export function SharedNotes(props: {
  pageId: string;
  username: string;
  connect: (id: string, docs: Map<string, Doc>) => Provider;
}) {
  return (
    <RichTextEditor label="Shared notes" collaborative>
      <EditorCollaboration
        id={props.pageId}
        username={props.username}
        providerFactory={props.connect}
      />
    </RichTextEditor>
  );
}
```

## Exports & Subpaths

### `@barqjs/arc-editor`

| Category | Exports |
| --- | --- |
| Editors & Renderers | `RichTextEditor`, `BlockEditor`, `RichTextRenderer`, `EditorDocument`, `EditorBridge`, `ExtensionPlugins`, `EditorToolbar`, `FloatingFormatToolbar`, `LinkEditor`, `MentionTypeahead`, `SlashCommandMenu`, `TypeaheadList`, `TypeaheadOption`, `TableControls`, `TableSizePicker`, `FindPanel`, `DocumentStatus`, `MarkdownDialog`, `BlockEditDialog`, `CodeBlockTools` |
| Extension & Block API | `defineBlock`, `defineEditorExtension`, `customizeExtensions`, `resolveExtensions`, `editorExtensions`, `hasExtension`, `loadExtension`, `documentPreset`, `chatPreset`, `commentPreset`, `BlockNode`, `$isBlockNode`, `storedBlockData`, `updateBlockData`, `editorMessages`, `provideEditorMessages` |
| Built-in Extensions | `richTextExtension`, `autoLinkExtension`, `dividerExtension`, `mentionExtension`, `tableExtension`, `CodeHighlightExtension`, `formattingExtension`, `calloutExtension`, `columnsExtension`, `toggleExtension`, `panelsExtension`, `sharedBlockExtension`, `footnoteExtension`, `findExtension`, `documentStatusExtension`, `pasteExtension`, `wordImportExtension`, `markdownDialogExtension`, `codeToolsExtension`, `codeRunExtension`, `imageExtension`, `mediaLibraryExtension`, `fileExtension`, `storedFilesExtension`, `recordingExtension`, `picturesExtension`, `embedExtension`, `mathExtension`, `chartExtension`, `graphExtension`, `drawingExtension`, `glossaryExtension`, `bibliographyExtension` |
| Headless & State | `createDocumentEditor`, `markdownToDocument`, `documentToMarkdown`, `documentToText`, `htmlToDocument`, `replaceDocument`, `wordToHtml`, `ommlToLatex`, `useEditorAutosave`, `useCharacterCount`, `countCharacters`, `useHistoryState`, `useSelectionFormat`, `useDocumentDirection`, `provideEditorMedia`, `useEditorMedia`, `EditorUploadsProvider`, `editorSignal`, `useRegistration` |

### `@barqjs/arc-editor/collaboration`

| Export | Description |
| --- | --- |
| `EditorCollaboration` | Yjs-backed collaborative editing plugin with Arc-toned cursors and CSS Highlight selections |
| `collaboratorTone` | Deterministic Arc tone picker for a collaborator's username |

## Documentation & Links

- **Docs**: https://salamaashoush.github.io/barq/
- **Arc Gallery**: https://salamaashoush.github.io/barq/arc/
- **Repository**: https://github.com/salamaashoush/barq

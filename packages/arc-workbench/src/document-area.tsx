import { type Child, Show, createSignal, getOwner, onCleanup, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { persisted } from "@barqjs/primitives/storage";

import {
  type Customisable,
  ResponsiveTabs,
  type SourceLocation,
  type TabItem,
  parts,
} from "@barqjs/arc";
import { arcLayer as arc, layout } from "@barqjs/arc/style";
import { type VirtualFs, nameOf } from "./virtual-fs.ts";

/** A span of a document, lines and columns from 1. */
export type DocumentSpan = Omit<SourceLocation, "uri">;

/** How a document opens. */
export interface OpenOptions {
  /** Select this span and scroll it into view once the editor shows the document. */
  at?: DocumentSpan;
  /** Move focus into the editor. */
  focus?: boolean;
  /**
   * A preview tab, which the next document opened as one takes the place of,
   * until it is edited, pressed twice or opened without `preview`.
   */
  preview?: boolean;
}

/**
 * What the last `open` asked of a document's editor. A new object each time,
 * so asking for the same place twice moves the caret there twice.
 */
export interface DocumentReveal {
  at?: DocumentSpan;
  focus: boolean;
}

/** An open document as its editor receives it. */
export interface OpenDocument {
  id: string;
  /** Not a file of the workspace: a page, a source the network holds. */
  readOnly: boolean;
  /** Where the editor puts the caret: give it to `MonacoEditor`'s `reveal`. */
  reveal: () => DocumentReveal | undefined;
}

/** A document's tab. */
export interface DocumentLabel {
  label: string;
  /** What a resting pointer shows: a file's whole path. */
  title?: string;
  icon?: Child;
}

/** How one kind of document is shown: a file, a module's page, a contract. */
export interface DocumentEditor {
  id: string;
  /** Whether this editor shows the document: by its path, or its scheme (`module://0/coin`). */
  matches: (documentId: string) => boolean;
  /** Its tab. @default the last segment of the id, the whole id as the title */
  label?: (documentId: string) => DocumentLabel;
  render: (document: OpenDocument) => Child;
  /** At the tab row's end while one of its documents is shown: run, format. */
  actions?: (document: OpenDocument) => Child;
}

/** The documents open in an editor area, in their order, and the one shown. */
export interface Documents {
  /**
   * Shows the document, opening a tab after the others when it has none, or
   * in the preview tab's place.
   */
  open(id: string, options?: OpenOptions): void;
  /** Makes the preview tab one that stays. */
  keep(id: string): void;
  /** The preview tab's document. */
  preview(): string | undefined;
  /** What the last `open` asked of the document's editor. */
  revealed(id: string): DocumentReveal | undefined;
  close(ids: readonly string[]): void;
  active(): string | undefined;
  list(): readonly string[];
  /** Every open document's id in its new order. */
  setOrder(ids: readonly string[]): void;
  /** Whether the document is a file of the workspace. */
  isFile(id: string): boolean;
}

export interface OpenDocumentsOptions {
  fs: VirtualFs;
  /** Open to start with, the first shown, when nothing was remembered. */
  initial?: readonly string[];
  /** Remember the open documents and the shown one under this name. */
  storageKey?: string;
  /** Hears documents closed, by a tab or by their file going, to let go of what they held. */
  onClose?: (ids: readonly string[]) => void;
}

function under(path: string, folder: string): boolean {
  return path === folder || path.startsWith(`${folder}/`);
}

/**
 * The open documents of a workspace, which follow its files: a moved file or
 * folder carries its tabs to the new path, a removed one closes them, and a
 * workspace loaded in place of another closes the files it no longer has.
 * Documents that are not files (a page, a source on a network) are only
 * closed by `close`.
 *
 * ```ts
 * const docs = openDocuments({ fs, initial: ["src/main.toy"] });
 * docs.open("README.md");
 * docs.open("src/util.toy", { at: { line: 12, column: 5 }, focus: true });
 * docs.open("src/lib.toy", { preview: true });
 * ```
 *
 * A document opened with `preview` takes the preview tab's place, as a
 * search result or a file pressed once in an explorer does, and stays once
 * its file is written, its tab is pressed twice, or it is opened without
 * `preview`. `at` and `focus` reach the document's editor through
 * `OpenDocument`'s `reveal`.
 */
export function openDocuments(options: OpenDocumentsOptions): Documents {
  const { fs, storageKey, onClose } = options;
  const initial = options.initial ?? [];
  const [list, setList] =
    storageKey === undefined
      ? createSignal<readonly string[]>(initial, { ownedWrite: true })
      : persisted<readonly string[]>(`arc-documents:${storageKey}:open`, initial);
  const [active, setActive] =
    storageKey === undefined
      ? createSignal<string | undefined>(initial[0], { ownedWrite: true })
      : persisted<string | undefined>(`arc-documents:${storageKey}:active`, initial[0]);
  // What is open as of the last change, read by the next one in the same
  // tick: the signals only show a write once the scheduler has flushed it.
  let open_ = untrack(list);
  let shown_ = untrack(active);
  let preview_: string | undefined;
  const files = new Set(open_.filter((id) => fs.entry(id)?.kind === "file"));
  const [previewed, setPreviewed] = createSignal<string | undefined>(undefined, {
    ownedWrite: true,
  });
  let reveals_: ReadonlyMap<string, DocumentReveal> = new Map();
  const [reveals, setReveals] = createSignal(reveals_, { ownedWrite: true });

  function setPreview(id: string | undefined): void {
    preview_ = id;
    setPreviewed(id);
  }
  function set(next: readonly string[], shown: string | undefined): void {
    open_ = next;
    shown_ = shown !== undefined && next.includes(shown) ? shown : next[0];
    if (preview_ !== undefined && !next.includes(preview_)) setPreview(undefined);
    setList(open_);
    setActive(shown_);
  }
  function setReveal(id: string, reveal: DocumentReveal | undefined): void {
    const next = new Map(reveals_);
    if (reveal === undefined) next.delete(id);
    else next.set(id, reveal);
    reveals_ = next;
    setReveals(next);
  }
  function forget(ids: Iterable<string>): void {
    for (const id of ids) if (reveals_.has(id)) setReveal(id, undefined);
  }
  function open(id: string, how?: OpenOptions): void {
    if (fs.entry(id)?.kind === "file") files.add(id);
    const now = open_;
    const replaced = preview_;
    if (now.includes(id)) {
      if (how?.preview !== true && id === preview_) setPreview(undefined);
      set(now, id);
    } else if (how?.preview === true && replaced !== undefined) {
      files.delete(replaced);
      set(
        now.map((one) => (one === replaced ? id : one)),
        id,
      );
      setPreview(id);
      forget([replaced]);
      onClose?.([replaced]);
    } else {
      set([...now, id], id);
      if (how?.preview === true) setPreview(id);
    }
    if (how?.at !== undefined || how?.focus === true) {
      setReveal(id, { at: how.at, focus: how.focus === true });
    }
  }
  function keep(id: string): void {
    if (preview_ === id) setPreview(undefined);
  }
  function close(ids: readonly string[]): void {
    const shut = new Set(ids);
    const now = open_;
    const shown = shown_;
    const left = now.filter((id) => !shut.has(id));
    let next = shown;
    if (shown !== undefined && shut.has(shown)) {
      const at = now.indexOf(shown);
      next =
        now.slice(at + 1).find((id) => !shut.has(id)) ??
        now
          .slice(0, at)
          .toReversed()
          .find((id) => !shut.has(id));
    }
    for (const id of shut) files.delete(id);
    set(left, next);
    const closed = now.filter((id) => shut.has(id));
    forget(closed);
    if (closed.length > 0) onClose?.(closed);
  }
  function setOrder(ids: readonly string[]): void {
    const now = new Set(open_);
    set(
      ids.filter((id) => now.has(id)),
      shown_,
    );
  }

  const stop = fs.onChange((change) => {
    if (change.kind === "move" && change.to !== undefined) {
      const from = change.path;
      const to = change.to;
      const carried = new Map(
        open_
          .filter((id) => files.has(id) && under(id, from))
          .map((id) => [id, to + id.slice(from.length)] as const),
      );
      for (const [was, now] of carried) {
        files.delete(was);
        files.add(now);
      }
      function moved(id: string): string {
        return carried.get(id) ?? id;
      }
      const previewing = preview_;
      set(open_.map(moved), shown_ === undefined ? undefined : moved(shown_));
      if (previewing !== undefined) setPreview(moved(previewing));
      forget(carried.keys());
    } else if (change.kind === "write") {
      keep(change.path);
    } else if (change.kind === "remove") {
      close(open_.filter((id) => files.has(id) && under(id, change.path)));
    } else if (change.kind === "load") {
      close(open_.filter((id) => files.has(id) && fs.entry(id)?.kind !== "file"));
    }
  });
  if (getOwner() !== null) onCleanup(stop);

  return {
    open,
    keep,
    preview: () => {
      previewed();
      return preview_;
    },
    revealed: (id) => {
      reveals();
      return reveals_.get(id);
    },
    close,
    // Tracked through the signals, answered from the last change, so a read
    // right after a call sees it.
    active: () => {
      active();
      return shown_;
    },
    list: () => {
      list();
      return open_;
    },
    setOrder,
    isFile: (id) => files.has(id),
  };
}

export const documentAreaStyles = variants({
  slots: {
    root: arc(layout.column, layout.minZero, { height: "100%" }),
    // A kept document's panel is `hidden`, and `display: flex` would otherwise
    // draw every document at once, one under another.
    panel: arc(layout.column, layout.grow, layout.minZeroBlock, {
      "&[hidden]": { display: "none" },
    }),
    empty: arc(layout.column, layout.grow, layout.minZeroBlock, { height: "100%" }),
  },
});

type Slots = ReturnType<typeof documentAreaStyles>;

export interface DocumentAreaProps extends Customisable<Slots> {
  documents: Documents;
  /** Tried in order; the first whose `matches` takes the id shows the document. */
  editors: readonly DocumentEditor[];
  /** Names the tab list: "Open files". */
  "aria-label": string;
  /** What shows while no document is open. */
  empty?: Child;
  id?: string;
}

/**
 * Where open documents live, a tab each over an editor area, and where a
 * document's id becomes its editor: a file goes to the code editor, a page of
 * a module to that page, each by the first `DocumentEditor` whose `matches`
 * takes it.
 *
 * ```tsx
 * const docs = openDocuments({ fs });
 * <DocumentArea
 *   aria-label="Open files"
 *   documents={docs}
 *   editors={[
 *     { id: "module", matches: (id) => id.startsWith("module://"), render: (doc) => <ModulePage id={doc.id} /> },
 *     { id: "file", matches: (id) => docs.isFile(id), render: (doc) => <Editor path={doc.id} /> },
 *   ]}
 * />
 * ```
 *
 * Editor tabs on `ResponsiveTabs`: they scroll, close by their button, a
 * middle click or Delete, move by dragging or from the keyboard, and hold
 * Close others and the rest in their menu. Every editor stays mounted while
 * its tab is open, so switching back finds it as it was left. The shown
 * document's editor puts its `actions` at the row's end.
 */
export function DocumentArea(props: DocumentAreaProps) {
  function cls(): Slots {
    return parts(documentAreaStyles(), props.classes);
  }
  function editorOf(id: string): DocumentEditor | undefined {
    return props.editors.find((one) => one.matches(id));
  }
  function documentOf(id: string): OpenDocument {
    return {
      id,
      readOnly: !props.documents.isFile(id),
      reveal: () => props.documents.revealed(id),
    };
  }
  function items(): TabItem[] {
    return props.documents.list().map((id) => {
      const named = editorOf(id)?.label?.(id);
      return {
        id,
        label: named?.label ?? nameOf(id),
        title: named?.title ?? id,
        icon: named?.icon,
        preview: props.documents.preview() === id,
      };
    });
  }
  function shownEditor(): DocumentEditor | undefined {
    const id = props.documents.active();
    return id === undefined ? undefined : editorOf(id);
  }
  function actions(): Child {
    const id = props.documents.active();
    return id === undefined ? undefined : editorOf(id)?.actions?.(documentOf(id));
  }
  return (
    <Show
      when={props.documents.list().length > 0}
      fallback={
        <div
          class={arc(cls().empty, props.class, props.className)}
          id={props.id}
          data-slot="document-area-empty"
        >
          {props.empty}
        </div>
      }
    >
      <ResponsiveTabs
        id={props.id}
        class={arc(cls().root, props.class, props.className)}
        classes={{ panel: cls().panel }}
        aria-label={props["aria-label"]}
        variant="editor"
        overflow="scroll"
        fill
        keepMounted
        items={items()}
        selectedKey={props.documents.active()}
        onSelectionChange={(id) => props.documents.open(id)}
        onClose={(ids) => props.documents.close(ids)}
        onReorder={(ids) => props.documents.setOrder(ids)}
        onKeep={(id) => props.documents.keep(id)}
        // Whether there are actions is the editor's to say, so the strip asks
        // without building them, and builds them once, where they are drawn:
        // built ahead, they claimed a hydrating page's nodes out of order.
        actions={shownEditor()?.actions === undefined ? undefined : <>{actions()}</>}
      >
        {(tab) => editorOf(tab.id)?.render(documentOf(tab.id))}
      </ResponsiveTabs>
    </Show>
  );
}

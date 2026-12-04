import { type Child, Show, createMemo, createSignal, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import type { Key } from "@barqjs/aria/collections";
import {
  Tree,
  TreeItem,
  TreeItemContent,
  TreeItemExpandButton,
  type TreeItemRenderState,
} from "@barqjs/aria/tree";
import { CaseSensitive } from "@barqjs/lucide/icons/case-sensitive";
import { ChevronDown } from "@barqjs/lucide/icons/chevron-down";
import { ChevronRight } from "@barqjs/lucide/icons/chevron-right";
import { FileText } from "@barqjs/lucide/icons/file-text";
import { ListChevronsDownUp } from "@barqjs/lucide/icons/list-chevrons-down-up";
import { ListChevronsUpDown } from "@barqjs/lucide/icons/list-chevrons-up-down";
import { Regex } from "@barqjs/lucide/icons/regex";
import { Replace } from "@barqjs/lucide/icons/replace";
import { ReplaceAll } from "@barqjs/lucide/icons/replace-all";
import { WholeWord } from "@barqjs/lucide/icons/whole-word";
import { X } from "@barqjs/lucide/icons/x";
import { icon } from "@barqjs/ui/shared-icon";
import { srOnly } from "@barqjs/ui/sr-only";

import {
  type ArcMessages,
  type Customisable,
  IconButton,
  type SourceLocation,
  documentFolder,
  documentName,
  parts,
  treeViewStyles,
  useArcMessages,
} from "@barqjs/arc";
import {
  arcLayer as arc,
  control,
  edge,
  fg,
  gap,
  glyph,
  interaction,
  layout,
  rounded,
  space,
  square,
  truncate,
  type,
} from "@barqjs/arc/style";
import * as english from "@barqjs/arc/english";
import { PaneHeader } from "./pane.tsx";
import type { VirtualFs } from "./virtual-fs.ts";

const WORDS = {
  searchFiles: english.searchFiles,
  replaceFiles: english.replaceFiles,
  toggleReplace: english.toggleReplace,
  matchCase: english.matchCase,
  matchWholeWord: english.matchWholeWord,
  useRegularExpression: english.useRegularExpression,
  replaceAll: english.replaceAll,
  replaceOne: english.replaceOne,
  replaceInFile: english.replaceInFile,
  dismissMatch: english.dismissMatch,
  searchSummary: english.searchSummary,
  searchCapped: english.searchCapped,
  searchNothing: english.searchNothing,
  searchStart: english.searchStart,
  searchInvalid: english.searchInvalid,
  collapseAll: english.collapseAll,
  expandAll: english.expandAll,
  clearSearch: english.clearSearch,
  replacedCount: english.replacedCount,
};

type Words = Pick<ArcMessages, keyof typeof WORDS>;

/** What to look for, and how. */
export interface WorkspaceQuery {
  text: string;
  matchCase?: boolean;
  wholeWord?: boolean;
  regex?: boolean;
}

/** One place a search matched: a file's path, its line and the columns, counted from 1. */
export interface WorkspaceMatch {
  path: string;
  line: number;
  column: number;
  /** Where the match ends, exclusive, on the same line. */
  endColumn: number;
  /** The line it is on. */
  text: string;
}

/** A query as one regular expression, or why it cannot be one. */
export function searchPattern(query: WorkspaceQuery): RegExp | SyntaxError | undefined {
  if (query.text === "") return undefined;
  let source =
    query.regex === true ? query.text : query.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (query.wholeWord === true) source = `\\b${source}\\b`;
  try {
    return new RegExp(source, query.matchCase === true ? "gu" : "giu");
  } catch (error) {
    return error instanceof SyntaxError ? error : new SyntaxError(String(error));
  }
}

/** Every match of `pattern` in `text`, line by line, at most `limit`. */
export function matchesIn(
  path: string,
  text: string,
  pattern: RegExp,
  limit: number,
): WorkspaceMatch[] {
  const found: WorkspaceMatch[] = [];
  const lines = text.split("\n");
  for (let at = 0; at < lines.length && found.length < limit; at++) {
    const line = lines[at] ?? "";
    pattern.lastIndex = 0;
    for (const match of line.matchAll(pattern)) {
      if (match[0] === "") continue;
      const column = (match.index ?? 0) + 1;
      found.push({ path, line: at + 1, column, endColumn: column + match[0].length, text: line });
      if (found.length >= limit) break;
    }
  }
  return found;
}

/**
 * `text` with every match of `pattern` replaced, `$1` and the rest read as a
 * regular expression's groups when the query is one. Matches in `skip`
 * (`line:column`) are left as they are.
 */
export function replaceIn(
  text: string,
  pattern: RegExp,
  replacement: string,
  regex: boolean,
  skip: ReadonlySet<string> = new Set(),
): Replaced {
  let count = 0;
  const lines = text.split("\n").map((line, at) => {
    pattern.lastIndex = 0;
    return line.replace(pattern, (...args: unknown[]) => {
      const whole = args[0] as string;
      const offset = args.at(-2) as number | Record<string, string>;
      const index = typeof offset === "number" ? offset : (args.at(-3) as number);
      if (whole === "" || skip.has(`${String(at + 1)}:${String(index + 1)}`)) return whole;
      count += 1;
      if (!regex) return replacement;
      return whole.replace(new RegExp(pattern.source, pattern.flags.replace("g", "")), replacement);
    });
  });
  return { text: lines.join("\n"), count };
}

interface FileMatches {
  path: string;
  matches: WorkspaceMatch[];
}

/** What a replacement made, and how many matches it replaced. */
export interface Replaced {
  text: string;
  count: number;
}

type Row =
  | { kind: "file"; key: string; path: string; matches: readonly WorkspaceMatch[] }
  | { kind: "match"; key: string; match: WorkspaceMatch };

function keyOf(match: WorkspaceMatch): string {
  return `${match.path}:${String(match.line)}:${String(match.column)}`;
}

const tree = treeViewStyles();

export const workspaceSearchStyles = variants({
  slots: {
    root: arc(layout.column, layout.minZero, { blockSize: "100%" }),
    form: arc(layout.row, gap[1], edge.bottom, {
      alignItems: "flex-start",
      padding: `${space.x1_5} ${space.x2} ${space.x2}`,
    }),
    toggle: arc({ marginBlockStart: "2px" }),
    fields: arc(layout.column, layout.grow, layout.minZero, gap[1]),
    field: arc(layout.row, layout.minZero, gap[0.5], control.filter, {
      flex: "none",
      alignItems: "center",
      paddingInlineEnd: "2px",
      "&:focus-within": { outline: "1px solid var(--ring)", outlineOffset: "-1px" },
      "&[data-invalid]": { borderColor: "var(--danger)" },
    }),
    input: arc(control.bareInput, layout.grow, layout.minZero, type.sm, {
      paddingInline: "0px",
      backgroundColor: "transparent",
    }),
    option: arc({
      '&[aria-pressed="true"]': {
        color: "var(--primary)",
        backgroundColor: "color-mix(in oklab, var(--primary) 14%, transparent)",
        boxShadow: "inset 0 0 0 1px color-mix(in oklab, var(--primary) 50%, transparent)",
      },
    }),
    message: arc(type.meta, { paddingInline: space.x3, paddingBlock: space.x1 }),
    error: arc(type.meta, fg.danger, { paddingInline: space.x3, paddingBlock: space.x1 }),
    results: arc(layout.grow, layout.minZeroBlock, layout.scrollBlock, { padding: space.x1 }),
    file: arc(layout.inlineCentre, layout.noShrink, glyph.sm, fg.muted),
    name: arc(type.medium, truncate, layout.minZero),
    folder: arc(type.meta, truncate, layout.minZero),
    count: arc(type.meta, type.numeric, layout.pushEnd, layout.noShrink, {
      minInlineSize: "1.25rem",
      paddingInline: space.x1_5,
      borderRadius: "999px",
      textAlign: "center",
      backgroundColor: "var(--muted)",
    }),
    preview: arc(type.sm, truncate, layout.minZero, layout.grow, { whiteSpace: "pre" }),
    hit: arc({
      backgroundColor: "color-mix(in oklab, var(--warning) 32%, transparent)",
      borderRadius: "2px",
      color: "inherit",
    }),
    removed: arc({
      backgroundColor: "color-mix(in oklab, var(--danger) 24%, transparent)",
      textDecorationLine: "line-through",
    }),
    added: arc({ backgroundColor: "color-mix(in oklab, var(--success) 26%, transparent)" }),
    actions: arc(layout.row, gap[0.5], layout.noShrink, interaction.reveal),
    action: arc(
      control.bare,
      layout.inlineCentre,
      rounded.sm,
      fg.muted,
      glyph.sm,
      square.x6,
      interaction.hover,
    ),
  },
});

type Slots = ReturnType<typeof workspaceSearchStyles>;

export interface WorkspaceSearchProps extends Customisable<Slots> {
  fs: VirtualFs;
  /** A match chosen: open its file there, the match selected. `uri` is the file's path. */
  onOpen: (location: SourceLocation) => void;
  /** The most matches shown, so a search for `e` stays quick. @default 2000 */
  limit?: number;
  /** Offer replacing, as an editor's search does. @default true */
  replace?: boolean;
  /** The files searched. @default every text file */
  include?: (path: string) => boolean;
  /** Its header's name. @default "Search" */
  title?: string;
}

/**
 * Search across a workspace's files, as an editor's Search view does: match
 * case, whole word and regular expression as toggles in the field (Alt+C,
 * Alt+W, Alt+R), the results by file, each match's line with the match
 * marked, and a press that opens it. With a replacement typed each match
 * shows what it becomes, and Replace runs on one match, on a file, or on
 * every match (Mod+Alt+Enter), each written through `fs`.
 *
 * ```tsx
 * <WorkspaceSearch fs={fs} onOpen={(at) => documents.open(at.uri, { at, preview: true })} />
 * ```
 *
 * A dismissed match or file leaves the results until the query changes. The
 * header collapses and expands every file and clears the search.
 */
export function WorkspaceSearch(props: WorkspaceSearchProps) {
  const messages = useArcMessages(WORDS);
  const [text, setText] = createSignal("");
  const [replacement, setReplacement] = createSignal("");
  const [replacing, setReplacing] = createSignal(false);
  const [matchCase, setMatchCase] = createSignal(false);
  const [wholeWord, setWholeWord] = createSignal(false);
  const [regex, setRegex] = createSignal(false);
  const [dismissed, setDismissed] = createSignal<ReadonlySet<string>>(new Set());
  const [folded, setFolded] = createSignal<ReadonlySet<string>>(new Set());
  const [said, setSaid] = createSignal("");
  function cls(): Slots {
    return parts(workspaceSearchStyles(), props.classes);
  }
  function limit(): number {
    return props.limit ?? 2000;
  }
  function query(): WorkspaceQuery {
    return { text: text(), matchCase: matchCase(), wholeWord: wholeWord(), regex: regex() };
  }
  const pattern = createMemo(() => searchPattern(query()));
  const found = createMemo(() => {
    const at = pattern();
    if (at === undefined || at instanceof SyntaxError)
      return { files: [], total: 0, capped: false };
    const gone = dismissed();
    const files: FileMatches[] = [];
    let total = 0;
    for (const path of props.fs.files()) {
      if (props.include !== undefined && !props.include(path)) continue;
      if (gone.has(path)) continue;
      const content = props.fs.read(path);
      if (content === undefined) continue;
      const matches = matchesIn(path, content, at, limit() - total + 1).filter(
        (match) => !gone.has(keyOf(match)),
      );
      if (matches.length === 0) continue;
      files.push({ path, matches });
      total += matches.length;
      if (total > limit()) break;
    }
    const capped = total > limit();
    if (capped) {
      const last = files.at(-1);
      if (last !== undefined) last.matches.length -= total - limit();
    }
    return { files, total: Math.min(total, limit()), capped };
  });
  const rows = createMemo<Row[]>(() =>
    found().files.map((file) => ({
      kind: "file",
      key: file.path,
      path: file.path,
      matches: file.matches,
    })),
  );
  function childrenOf(row: Row): Row[] | undefined {
    return row.kind === "file"
      ? row.matches.map((match) => ({ kind: "match", key: keyOf(match), match }))
      : undefined;
  }
  function expanded(): Key[] {
    return found()
      .files.map((file) => file.path)
      .filter((path) => !folded().has(path));
  }
  function location(match: WorkspaceMatch): SourceLocation {
    return {
      uri: match.path,
      line: match.line,
      column: match.column,
      endLine: match.line,
      endColumn: match.endColumn,
    };
  }
  function edited(): void {
    setDismissed(new Set<string>());
    setSaid("");
  }
  function dismiss(key: string): void {
    setDismissed(new Set([...dismissed(), key]));
  }
  function replaceFile(path: string, only?: WorkspaceMatch): number {
    const at = untrack(pattern);
    const content = props.fs.read(path);
    if (at === undefined || at instanceof SyntaxError || content === undefined) return 0;
    const file = untrack(found).files.find((one) => one.path === path);
    const keep = new Set(
      (file?.matches ?? [])
        .filter((match) => only !== undefined && keyOf(match) !== keyOf(only))
        .map((match) => `${String(match.line)}:${String(match.column)}`),
    );
    for (const key of untrack(dismissed)) {
      if (key.startsWith(`${path}:`)) keep.add(key.slice(path.length + 1));
    }
    const next = replaceIn(content, at, untrack(replacement), untrack(regex), keep);
    if (next.count > 0) props.fs.write(path, next.text);
    return next.count;
  }
  function replaceAll(): void {
    let results = 0;
    let files = 0;
    for (const file of untrack(found).files) {
      const count = replaceFile(file.path);
      results += count;
      if (count > 0) files += 1;
    }
    setSaid(messages().replacedCount(results, files));
  }
  function onKeyDown(event: KeyboardEvent): void {
    if (event.altKey && !event.ctrlKey && !event.metaKey) {
      const code = event.code;
      if (code === "KeyC") setMatchCase(!matchCase());
      else if (code === "KeyW") setWholeWord(!wholeWord());
      else if (code === "KeyR") setRegex(!regex());
      else return;
      event.preventDefault();
      edited();
      return;
    }
    if (event.key === "Enter" && event.altKey && (event.ctrlKey || event.metaKey) && replacing()) {
      event.preventDefault();
      replaceAll();
    }
  }
  function summary(): string {
    const state = found();
    if (text() === "") return messages().searchStart;
    if (pattern() instanceof SyntaxError) return "";
    if (state.total === 0) return messages().searchNothing;
    const words = messages().searchSummary(state.total, state.files.length);
    return state.capped ? `${words}. ${messages().searchCapped(limit())}` : words;
  }
  function option(
    label: string,
    pressed: () => boolean,
    set: (on: boolean) => void,
    face: Child,
    keys: string,
  ): Child {
    return (
      <IconButton
        label={label}
        size="xs"
        variant="ghost"
        class={cls().option}
        tooltipSide="bottom"
        shortcut={keys}
        isPressed={pressed()}
        onPress={() => {
          set(!pressed());
          edited();
        }}
      >
        {face}
      </IconButton>
    );
  }

  return (
    <section
      class={arc(cls().root, props.class, props.className)}
      data-slot="workspace-search"
      aria-label={props.title ?? messages().searchFiles}
    >
      <PaneHeader
        title={props.title ?? messages().searchFiles}
        actions={
          <>
            <IconButton
              label={messages().clearSearch}
              size="xs"
              variant="ghost"
              tooltipSide="bottom"
              isDisabled={text() === ""}
              onPress={() => {
                setText("");
                setReplacement("");
                edited();
              }}
            >
              <X />
            </IconButton>
            <Show
              when={folded().size < found().files.length}
              fallback={
                <IconButton
                  label={messages().expandAll}
                  size="xs"
                  variant="ghost"
                  tooltipSide="bottom"
                  isDisabled={found().files.length === 0}
                  onPress={() => setFolded(new Set<string>())}
                >
                  <ListChevronsUpDown />
                </IconButton>
              }
            >
              <IconButton
                label={messages().collapseAll}
                size="xs"
                variant="ghost"
                tooltipSide="bottom"
                isDisabled={found().files.length === 0}
                onPress={() => setFolded(new Set(found().files.map((file) => file.path)))}
              >
                <ListChevronsDownUp />
              </IconButton>
            </Show>
          </>
        }
      />
      <div class={cls().form} data-slot="workspace-search-form" onKeyDown={onKeyDown}>
        <Show when={props.replace !== false}>
          <IconButton
            label={messages().toggleReplace}
            size="xs"
            variant="ghost"
            class={cls().toggle}
            isPressed={replacing()}
            onPress={() => setReplacing(!replacing())}
          >
            <Show
              when={replacing()}
              fallback={<ChevronRight class={icon.directional} aria-hidden="true" />}
            >
              <ChevronDown aria-hidden="true" />
            </Show>
          </IconButton>
        </Show>
        <div class={cls().fields}>
          <div class={cls().field} data-invalid={pattern() instanceof SyntaxError ? "" : undefined}>
            <input
              type="search"
              class={cls().input}
              data-slot="workspace-search-input"
              aria-label={messages().searchFiles}
              aria-invalid={pattern() instanceof SyntaxError ? "true" : undefined}
              placeholder={messages().searchFiles}
              value={text()}
              onInput={(event: Event) => {
                setText((event.currentTarget as HTMLInputElement).value);
                edited();
              }}
            />
            {option(messages().matchCase, matchCase, setMatchCase, <CaseSensitive />, "Alt+C")}
            {option(messages().matchWholeWord, wholeWord, setWholeWord, <WholeWord />, "Alt+W")}
            {option(messages().useRegularExpression, regex, setRegex, <Regex />, "Alt+R")}
          </div>
          <Show when={replacing() && props.replace !== false}>
            <div class={cls().field}>
              <input
                type="text"
                class={cls().input}
                data-slot="workspace-replace-input"
                aria-label={messages().replaceFiles}
                placeholder={messages().replaceFiles}
                value={replacement()}
                onInput={(event: Event) =>
                  setReplacement((event.currentTarget as HTMLInputElement).value)
                }
              />
              <IconButton
                label={messages().replaceAll}
                size="xs"
                variant="ghost"
                tooltipSide="bottom"
                isDisabled={found().total === 0}
                onPress={replaceAll}
              >
                <ReplaceAll />
              </IconButton>
            </div>
          </Show>
        </div>
      </div>
      <Show when={pattern() instanceof SyntaxError}>
        <div class={cls().error} role="alert" data-slot="workspace-search-error">
          {messages().searchInvalid}
        </div>
      </Show>
      <div class={cls().message} role="status" data-slot="workspace-search-summary">
        {said() || summary()}
      </div>
      <div class={cls().results}>
        <Show when={rows().length > 0}>
          <Tree<Row>
            class={tree.root}
            data-slot="workspace-search-results"
            aria-label={messages().searchFiles}
            items={rows()}
            getKey={(row: Row) => row.key}
            getTextValue={(row: Row) => (row.kind === "file" ? row.path : row.match.text)}
            getChildren={childrenOf}
            expandedKeys={expanded()}
            onExpandedChange={(keys: Set<Key>) => {
              setFolded(
                new Set(
                  found()
                    .files.map((file) => file.path)
                    .filter((path) => !keys.has(path)),
                ),
              );
            }}
            onAction={(key: Key) => {
              for (const file of found().files) {
                const match = file.matches.find((one) => keyOf(one) === key);
                if (match !== undefined) {
                  props.onOpen(location(match));
                  return;
                }
              }
            }}
          >
            {(row: Row) => (
              <TreeItem
                class={tree.row}
                data-slot={`workspace-search-${row.kind}`}
                hasChildItems={row.kind === "file"}
              >
                <TreeItemContent>
                  {(state: TreeItemRenderState) => (
                    <ResultLine
                      row={row}
                      state={state}
                      classes={cls()}
                      words={messages()}
                      replacement={
                        replacing() && props.replace !== false ? replacement() : undefined
                      }
                      onDismiss={() => dismiss(row.key)}
                      onReplace={() => {
                        const count =
                          row.kind === "file"
                            ? replaceFile(row.path)
                            : replaceFile(row.match.path, row.match);
                        setSaid(messages().replacedCount(count, count > 0 ? 1 : 0));
                      }}
                    />
                  )}
                </TreeItemContent>
              </TreeItem>
            )}
          </Tree>
        </Show>
      </div>
    </section>
  );
}

interface ResultLineProps {
  row: Row;
  state: TreeItemRenderState;
  classes: Slots;
  words: Words;
  replacement: string | undefined;
  onDismiss: () => void;
  onReplace: () => void;
}

const LEAD = 12;

function ResultLine(props: ResultLineProps) {
  const row = props.row;
  const c = props.classes;
  function actions(): Child {
    return (
      <span class={c.actions} data-slot="workspace-search-actions">
        <Show when={props.replacement !== undefined}>
          <button
            type="button"
            tabIndex={-1}
            class={c.action}
            aria-label={row.kind === "file" ? props.words.replaceInFile : props.words.replaceOne}
            title={row.kind === "file" ? props.words.replaceInFile : props.words.replaceOne}
            onClick={(event: MouseEvent) => {
              event.stopPropagation();
              props.onReplace();
            }}
          >
            {row.kind === "file" ? (
              <ReplaceAll aria-hidden="true" />
            ) : (
              <Replace aria-hidden="true" />
            )}
          </button>
        </Show>
        <button
          type="button"
          tabIndex={-1}
          class={c.action}
          aria-label={props.words.dismissMatch}
          title={props.words.dismissMatch}
          onClick={(event: MouseEvent) => {
            event.stopPropagation();
            props.onDismiss();
          }}
        >
          <X aria-hidden="true" />
        </button>
      </span>
    );
  }
  if (row.kind === "file") {
    return (
      <div class={tree.content} data-slot="workspace-search-content">
        <TreeItemExpandButton class={tree.expand}>
          <ChevronRight class={icon.directional} aria-hidden="true" />
        </TreeItemExpandButton>
        <span class={c.file} aria-hidden="true">
          <FileText />
        </span>
        <span class={c.name}>{documentName(row.path)}</span>
        <Show when={documentFolder(row.path) !== ""}>
          <span class={c.folder} dir="ltr">
            {documentFolder(row.path)}
          </span>
        </Show>
        <span class={c.count}>{row.matches.length}</span>
        {actions()}
      </div>
    );
  }
  const match = row.match;
  const start = Math.max(0, match.column - 1 - LEAD);
  const before = match.text.slice(start, match.column - 1).trimStart();
  const hit = match.text.slice(match.column - 1, match.endColumn - 1);
  const after = match.text.slice(match.endColumn - 1);
  return (
    <div class={tree.content} data-slot="workspace-search-content">
      <span class={tree.spacer} />
      <span class={c.preview} dir="ltr">
        {start > 0 ? `…${before}` : before}
        <Show
          when={props.replacement !== undefined && props.replacement !== ""}
          fallback={<mark class={c.hit}>{hit}</mark>}
        >
          <del class={c.removed}>{hit}</del>
          <ins class={c.added}>{props.replacement}</ins>
        </Show>
        {after}
      </span>
      <span class={srOnly}>{`${String(match.line)}:${String(match.column)}`}</span>
      {actions()}
    </div>
  );
}

import type { StoredNode } from "./extension.ts";

/** Source types supported by structured citations. */
export const SOURCE_KINDS = ["book", "article", "web"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

/** Citation styles: APA 7, MLA 9, and Chicago notes/bibliography. */
export const CITATION_STYLES = ["apa", "mla", "chicago"] as const;
export type CitationStyle = (typeof CITATION_STYLES)[number];

/** Structured bibliographic source stored on a footnote's `source` field. */
export interface FootnoteSource {
  kind: SourceKind;
  style: CitationStyle;
  authors: string;
  title: string;
  /** Publisher (book), journal (article), or website name (web). */
  container: string;
  /** Year (`YYYY`) or ISO date (`YYYY-MM-DD`). */
  date: string;
  volume: string;
  issue: string;
  pages: string;
  url: string;
}

export const EMPTY_SOURCE: FootnoteSource = {
  kind: "book",
  style: "apa",
  authors: "",
  title: "",
  container: "",
  date: "",
  volume: "",
  issue: "",
  pages: "",
  url: "",
};

/** A text segment in a formatted citation, optionally italicized. */
export interface CitationRun {
  text: string;
  italic?: boolean;
}

interface ParsedName {
  last: string;
  first: string;
}

/** Type guard for a valid stored `FootnoteSource` object. */
export function isFootnoteSource(value: unknown): value is FootnoteSource {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.kind === "string" &&
    (SOURCE_KINDS as readonly string[]).includes(record.kind) &&
    typeof record.style === "string" &&
    (CITATION_STYLES as readonly string[]).includes(record.style) &&
    typeof record.authors === "string" &&
    typeof record.title === "string"
  );
}

/** Normalises any partial/unknown source into a full `FootnoteSource`. */
export function normaliseSource(value: unknown): FootnoteSource | null {
  if (!isFootnoteSource(value)) return null;
  const r = value as unknown as Record<string, unknown>;
  return {
    kind: value.kind,
    style: value.style,
    authors: value.authors,
    title: value.title,
    container: typeof r.container === "string" ? r.container : "",
    date: typeof r.date === "string" ? r.date : "",
    volume: typeof r.volume === "string" ? r.volume : "",
    issue: typeof r.issue === "string" ? r.issue : "",
    pages: typeof r.pages === "string" ? r.pages : "",
    url: typeof r.url === "string" ? r.url : "",
  };
}

function namesOf(authors: string): ParsedName[] {
  return authors
    .split(/[;؛]/u)
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => {
      const [last = "", first = ""] = name.split(/[,،]/u).map((part) => part.trim());
      return { last, first };
    });
}

function initials(first: string): string {
  return first
    .split(/[\s-]+/u)
    .filter(Boolean)
    .map((part) => `${part[0] ?? ""}.`)
    .join(" ");
}

function listed(names: readonly string[], and: string, comma = true): string {
  if (names.length <= 1) return names.join("");
  if (names.length === 2) return `${names[0] ?? ""} ${and} ${names[1] ?? ""}`;
  return `${names.slice(0, -1).join(", ")}${comma ? "," : ""} ${and} ${names.at(-1) ?? ""}`;
}

function apaAuthors(names: readonly ParsedName[]): string {
  const written = names.map(({ last, first }) => (first ? `${last}, ${initials(first)}` : last));
  if (written.length <= 1) return written.join("");
  if (written.length === 2) return `${written[0] ?? ""}, & ${written[1] ?? ""}`;
  return `${written.slice(0, -1).join(", ")}, & ${written.at(-1) ?? ""}`;
}

function mlaAuthors(names: readonly ParsedName[]): string {
  const [first, second] = names;
  if (first === undefined) return "";
  const lead = first.first ? `${first.last}, ${first.first}` : first.last;
  if (names.length === 1) return lead;
  if (names.length === 2 && second !== undefined) {
    return `${lead}, and ${[second.first, second.last].filter(Boolean).join(" ")}`;
  }
  return `${lead}, et al`;
}

function chicagoAuthors(names: readonly ParsedName[]): string {
  const written = names.map(({ last, first }) => [first, last].filter(Boolean).join(" "));
  if (written.length > 3) return `${written[0] ?? ""} et al.`;
  return listed(written, "and");
}

function chicagoListed(names: readonly ParsedName[]): string {
  const written = names.map(({ last, first }, index) =>
    index === 0 ? (first ? `${last}, ${first}` : last) : [first, last].filter(Boolean).join(" "),
  );
  return listed(written, "and");
}

function dated(date: string, order: CitationStyle, locale: string): string {
  const [year = "", month, day] = date.split("-");
  if (!month || !day) return year;
  const when = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (Number.isNaN(when.getTime())) return year;
  const monthName = new Intl.DateTimeFormat(locale, {
    month: order === "mla" ? "short" : "long",
    timeZone: "UTC",
  }).format(when);
  const dayNumber = String(Number(day));
  if (order === "apa") return `${year}, ${monthName} ${dayNumber}`;
  if (order === "mla") return `${dayNumber} ${monthName} ${year}`;
  return `${monthName} ${dayNumber}, ${year}`;
}

function ended(text: string): string {
  return /[.?!]$/u.test(text) ? text : `${text}.`;
}

function after(text: string): string {
  return /[.?!]$/u.test(text) ? " " : ". ";
}

function trimRuns(runs: CitationRun[]): CitationRun[] {
  const last = runs.at(-1);
  if (last !== undefined) last.text = last.text.trimEnd();
  return runs;
}

/** Formats a source for a footnote citation in APA 7, MLA 9, or Chicago style. */
export function formatSource(source: FootnoteSource, locale = "en"): CitationRun[] {
  const names = namesOf(source.authors);
  const runs: CitationRun[] = [];
  function add(text: string, italic = false): void {
    if (text !== "") runs.push(italic ? { text, italic } : { text });
  }
  const year = source.date.slice(0, 4);
  const pages = source.pages.trim();
  if (source.style === "apa") {
    const who = apaAuthors(names);
    add(who ? `${ended(who)} ` : "");
    add(source.date ? `(${dated(source.date, "apa", locale)}). ` : "(n.d.). ");
    if (source.kind === "article") {
      add(source.title ? `${ended(source.title)} ` : "");
      add(source.container, true);
      add(source.volume ? `, ${source.volume}` : "", true);
      add(source.issue ? `(${source.issue})` : "");
      add(pages ? `, ${pages}` : "");
      add(source.container ? ". " : "");
    } else {
      add(source.title, true);
      add(source.title ? after(source.title) : "");
      add(source.container ? `${ended(source.container)} ` : "");
    }
    add(source.url);
  } else if (source.style === "mla") {
    const who = mlaAuthors(names);
    add(who ? `${ended(who)} ` : "");
    if (source.kind === "book") {
      add(source.title, true);
      add(source.title ? after(source.title) : "");
      add(
        [source.container, year].filter(Boolean).join(", ") +
          (source.container || year ? ". " : ""),
      );
    } else {
      add(source.title ? `“${ended(source.title)}” ` : "");
      add(source.container, true);
      const rest = [
        source.volume ? `vol. ${source.volume}` : "",
        source.issue ? `no. ${source.issue}` : "",
        source.date ? dated(source.date, "mla", locale) : "",
        pages ? `pp. ${pages}` : "",
        source.url,
      ].filter(Boolean);
      add(rest.length > 0 ? `, ${rest.join(", ")}.` : source.container ? "." : "");
    }
  } else {
    const who = chicagoAuthors(names);
    add(who ? `${who}, ` : "");
    if (source.kind === "book") {
      add(source.title, true);
      const facts = [source.container, year].filter(Boolean).join(", ");
      add(facts ? ` (${facts})` : "");
      add(pages ? `, ${pages}` : "");
      add(".");
    } else {
      add(source.title ? `“${source.title},” ` : "");
      add(source.container, source.kind === "article");
      add(source.volume ? ` ${source.volume}` : "");
      add(source.issue ? `, no. ${source.issue}` : "");
      const when = source.date ? dated(source.date, "chicago", locale) : "";
      add(when ? (source.kind === "article" ? ` (${year})` : `, ${when}`) : "");
      add(pages ? `: ${pages}` : "");
      add(source.url ? `, ${source.url}` : "");
      add(".");
    }
  }
  return runs;
}

/** Formats a source for a bibliography / reference list entry. */
export function formatReference(source: FootnoteSource, locale = "en"): CitationRun[] {
  if (source.style !== "chicago") return trimRuns(formatSource(source, locale));
  const runs: CitationRun[] = [];
  function add(text: string, italic = false): void {
    if (text !== "") runs.push(italic ? { text, italic } : { text });
  }
  const who = chicagoListed(namesOf(source.authors));
  const year = source.date.slice(0, 4);
  add(who ? `${ended(who)} ` : "");
  if (source.kind === "book") {
    add(source.title, true);
    add(source.title ? after(source.title) : "");
    const facts = [source.container, year].filter(Boolean).join(", ");
    add(facts ? `${facts}.` : "");
  } else if (source.kind === "article") {
    add(source.title ? `“${ended(source.title)}” ` : "");
    add(source.container, true);
    add(source.volume ? ` ${source.volume}` : "");
    add(source.issue ? `, no. ${source.issue}` : "");
    add(year ? ` (${year})` : "");
    add(source.pages.trim() ? `: ${source.pages.trim()}` : "");
    add(source.container || source.volume || year ? ". " : "");
    add(source.url ? ended(source.url) : "");
  } else {
    add(source.title ? `“${ended(source.title)}” ` : "");
    add(source.container ? `${ended(source.container)} ` : "");
    add(source.date ? `${ended(dated(source.date, "chicago", locale))} ` : "");
    add(source.url ? ended(source.url) : "");
  }
  return trimRuns(runs);
}

/** Formats a source as plain text for search, clipboard, or alt labels. */
export function sourceText(source: FootnoteSource, locale = "en"): string {
  return formatSource(source, locale)
    .map((r) => r.text)
    .join("");
}

export interface Bibliography {
  /** Dominant citation style used across the document's footnotes. */
  style: CitationStyle;
  entries: CitationRun[][];
}

function sourceKey(source: FootnoteSource): string {
  return [
    source.kind,
    source.authors,
    source.title,
    source.container,
    source.date,
    source.volume,
    source.issue,
    source.url,
  ]
    .map((part) => part.trim().toLocaleLowerCase())
    .join("\u0000");
}

function sortName(source: FootnoteSource): string {
  return source.authors.split(/[;؛]/u)[0]?.split(/[,،]/u)[0]?.trim() || source.title.trim();
}

/** Deduplicates cited sources and sorts them alphabetically for `locale`. */
export function bibliographyOf(
  sources: readonly FootnoteSource[],
  locale = "en",
): Bibliography | null {
  const kept = new Map<string, FootnoteSource>();
  const uses = new Map<CitationStyle, number>();
  for (const source of sources) {
    if (!source.authors.trim() && !source.title.trim()) continue;
    uses.set(source.style, (uses.get(source.style) ?? 0) + 1);
    const key = sourceKey(source);
    if (!kept.has(key)) kept.set(key, source);
  }
  if (kept.size === 0) return null;
  const collator = new Intl.Collator(locale, { sensitivity: "base", numeric: true });
  const ordered = [...kept.values()].toSorted(
    (a, b) =>
      collator.compare(sortName(a), sortName(b)) ||
      collator.compare(a.date, b.date) ||
      collator.compare(a.title, b.title),
  );
  let style: CitationStyle = "apa";
  let most = 0;
  for (const [each, count] of uses) {
    if (count > most) {
      style = each;
      most = count;
    }
  }
  return {
    style,
    entries: ordered.map((s) => formatReference(s, locale)),
  };
}

/** Counts footnote nodes anywhere inside a serialized document tree. */
export function footnoteCount(root: StoredNode | undefined): number {
  if (root === undefined) return 0;
  let count = 0;
  const queue: StoredNode[] = [root];
  while (queue.length > 0) {
    const node = queue.shift();
    if (node === undefined) continue;
    if (node.type === "footnote") count++;
    if (node.children !== undefined) queue.unshift(...node.children);
  }
  return count;
}

/** Collects every valid `FootnoteSource` from a serialized document tree. */
export function documentSources(root: StoredNode | undefined): FootnoteSource[] {
  if (root === undefined) return [];
  const found: FootnoteSource[] = [];
  const queue: StoredNode[] = [root];
  while (queue.length > 0) {
    const node = queue.shift();
    if (node === undefined) continue;
    if (node.type === "footnote") {
      const parsed = normaliseSource(node.source);
      if (parsed !== null) found.push(parsed);
    } else if (node.children !== undefined) {
      queue.unshift(...node.children);
    }
  }
  return found;
}

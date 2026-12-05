import type { TestNode } from "@barqjs/arc-workbench";

interface Token {
  type: "id" | "string" | "punct";
  value: string;
  line: number;
}

const IDENTIFIER = /[A-Za-z_$][\w$]*/y;

/** The source as identifiers, strings and punctuation, comments left out. */
function tokens(source: string): Token[] {
  const out: Token[] = [];
  let line = 1;
  let at = 0;
  while (at < source.length) {
    const char = source[at] ?? "";
    if (char === "\n") {
      line++;
      at++;
    } else if (/\s/.test(char)) at++;
    else if (source.startsWith("//", at)) {
      const end = source.indexOf("\n", at);
      at = end === -1 ? source.length : end;
    } else if (source.startsWith("/*", at)) {
      const end = source.indexOf("*/", at + 2);
      const stop = end === -1 ? source.length : end + 2;
      for (let one = at; one < stop; one++) if (source[one] === "\n") line++;
      at = stop;
    } else if (char === '"' || char === "'" || char === "`") {
      const start = line;
      let value = "";
      let depth = 0;
      at++;
      while (at < source.length) {
        const next = source[at] ?? "";
        if (next === "\\") {
          value += source.slice(at, at + 2);
          at += 2;
          continue;
        }
        if (next === "\n") line++;
        if (char === "`" && next === "$" && source[at + 1] === "{") depth++;
        else if (char === "`" && depth > 0 && next === "}") depth--;
        else if (next === char && depth === 0) break;
        value += next;
        at++;
      }
      at++;
      out.push({ type: "string", value: value.replace(/\\(.)/g, "$1"), line: start });
    } else {
      IDENTIFIER.lastIndex = at;
      const word = IDENTIFIER.exec(source);
      if (word !== null) {
        out.push({ type: "id", value: word[0], line });
        at += word[0].length;
      } else {
        out.push({ type: "punct", value: char, line });
        at++;
      }
    }
  }
  return out;
}

const SUITES = new Set(["describe", "suite"]);
const TESTS = new Set(["test", "it"]);
const TAKES_ARGUMENT = new Set(["each", "skipIf", "runIf", "for"]);

interface Found {
  name: string;
  line: number;
  suite: boolean;
  children: Found[];
}

/** A suite whose body is open, at the brace depth inside it. */
interface Open {
  found: Found;
  depth: number;
}

/** Past the balanced parenthesis that opens at `at`; `at` itself when it is not one. */
function pastParentheses(list: readonly Token[], at: number): number {
  if (list[at]?.value !== "(") return at;
  let depth = 0;
  for (let one = at; one < list.length; one++) {
    const token = list[one];
    if (token?.type !== "punct") continue;
    if (token.value === "(") depth++;
    else if (token.value === ")" && --depth === 0) return one + 1;
  }
  return list.length;
}

/**
 * The suites and tests a TypeScript or JavaScript test file registers, read
 * from its text before it runs: each `describe`, `test` and `it` call (with
 * `.skip`, `.only`, `.todo`, `.each(...)` and the rest) whose name is a
 * string, nested as written, with the line it is on. Ids are the names from
 * the file down joined by ` › `, as the preview's runner reports them, so a
 * run fills these rows in place.
 */
export function discoverTests(path: string, source: string): TestNode {
  const list = tokens(source);
  const top: Found[] = [];
  const open: Open[] = [];
  let depth = 0;
  let pending: Found | undefined;
  for (let at = 0; at < list.length; at++) {
    const token = list[at];
    if (token === undefined) break;
    if (token.type === "punct") {
      if (token.value === "{") {
        depth++;
        if (pending !== undefined) {
          open.push({ found: pending, depth });
          pending = undefined;
        }
      } else if (token.value === "}") {
        depth--;
        while ((open.at(-1)?.depth ?? -1) > depth) open.pop();
      }
      continue;
    }
    if (token.type !== "id" || (!SUITES.has(token.value) && !TESTS.has(token.value))) continue;
    if (list[at - 1]?.value === ".") continue;
    let next = at + 1;
    while (list[next]?.value === "." && list[next + 1]?.type === "id") {
      const modifier = list[next + 1]?.value ?? "";
      next += 2;
      if (TAKES_ARGUMENT.has(modifier)) next = pastParentheses(list, next);
    }
    const name = list[next + 1];
    if (list[next]?.value !== "(" || name?.type !== "string") continue;
    const found: Found = {
      name: name.value,
      line: token.line,
      suite: SUITES.has(token.value),
      children: [],
    };
    (open.at(-1)?.found.children ?? top).push(found);
    if (found.suite) pending = found;
    at = next + 1;
  }

  const used = new Map<string, number>();
  function node(found: Found, parent: string): TestNode {
    const base = parent === "" ? found.name : `${parent} › ${found.name}`;
    const seen = (used.get(base) ?? 0) + 1;
    used.set(base, seen);
    const id = seen === 1 ? base : `${base} #${String(seen)}`;
    return {
      id: `${path}::${id}`,
      name: found.name,
      location: { uri: path, line: found.line },
      ...(found.suite
        ? { children: found.children.map((child) => node(child, id)) }
        : { status: "queued" as const }),
    };
  }
  return {
    id: path,
    name: path,
    location: { uri: path, line: 1 },
    children: top.map((found) => node(found, "")),
  };
}

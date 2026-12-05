import type { Problem, TestNode } from "@barqjs/arc-workbench";
import type { TestProvider } from "@barqjs/arc-playground";

/** A value of Calc: a number, or why a line did not work out. */
type Value = number;

const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_]\w*)|(==|[-+*/^()=]))/y;

/** Calc's expressions: numbers, names, `+ - * / ^`, brackets, and `==` for a check. */
export function evaluate(text: string, names: ReadonlyMap<string, Value>): Value | boolean {
  const tokens: string[] = [];
  TOKEN.lastIndex = 0;
  let at = 0;
  while (at < text.length) {
    TOKEN.lastIndex = at;
    const found = TOKEN.exec(text);
    if (found === null) {
      if (text.slice(at).trim() === "") break;
      throw new Error(`Calc cannot read "${text.slice(at).trim()}"`);
    }
    tokens.push(found[1] ?? found[2] ?? found[3] ?? "");
    at = TOKEN.lastIndex;
  }
  let next = 0;
  function peek(): string | undefined {
    return tokens[next];
  }
  function atom(): Value {
    const token = tokens[next++];
    if (token === undefined) throw new Error("Calc expected a value at the end");
    if (token === "(") {
      const inner = sum();
      if (tokens[next++] !== ")") throw new Error("Calc expected )");
      return inner;
    }
    if (token === "-") return -atom();
    if (/^\d/.test(token)) return Number(token);
    const named = names.get(token);
    if (named === undefined) throw new Error(`Calc has no ${token}`);
    return named;
  }
  function power(): Value {
    const base = atom();
    if (peek() === "^") {
      next++;
      return base ** power();
    }
    return base;
  }
  function product(): Value {
    let value = power();
    while (peek() === "*" || peek() === "/")
      value = tokens[next++] === "*" ? value * power() : value / power();
    return value;
  }
  function sum(): Value {
    let value = product();
    while (peek() === "+" || peek() === "-")
      value = tokens[next++] === "+" ? value + product() : value - product();
    return value;
  }
  const left = sum();
  if (peek() === "==") {
    next++;
    return Math.abs(left - sum()) < 1e-9;
  }
  if (next < tokens.length) throw new Error(`Calc did not expect "${tokens[next] ?? ""}"`);
  return left;
}

interface Line {
  kind: "let" | "print" | "check";
  name?: string;
  text: string;
  line: number;
}

function lines(source: string): Line[] {
  return source.split("\n").flatMap((raw, index): Line[] => {
    const text = raw.replace(/#.*/, "").trim();
    const bound = /^let\s+([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(text);
    if (bound !== null)
      return [{ kind: "let", name: bound[1], text: bound[2] ?? "", line: index + 1 }];
    if (text.startsWith("print ")) return [{ kind: "print", text: text.slice(6), line: index + 1 }];
    if (text.startsWith("check ")) return [{ kind: "check", text: text.slice(6), line: index + 1 }];
    return [];
  });
}

export interface CalcRun {
  printed: string[];
  node: TestNode;
}

/** Runs a Calc file: its lets in order, what it prints, and each check as a test. */
export function run(path: string, source: string): CalcRun {
  const names = new Map<string, Value>();
  const printed: string[] = [];
  const children: TestNode[] = [];
  for (const one of lines(source)) {
    try {
      const value = evaluate(one.text, names);
      if (one.kind === "let" && one.name !== undefined) names.set(one.name, Number(value));
      if (one.kind === "print") printed.push(String(value));
      if (one.kind === "check") {
        children.push({
          id: `${path}#${String(one.line)}`,
          name: one.text,
          status: value === true ? "passed" : "failed",
          location: { uri: path, line: one.line },
          ...(value === true
            ? {}
            : {
                failure: {
                  message: `${one.text} does not hold`,
                  location: { uri: path, line: one.line },
                },
              }),
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (one.kind === "check") {
        children.push({
          id: `${path}#${String(one.line)}`,
          name: one.text,
          status: "failed",
          location: { uri: path, line: one.line },
          failure: { message, location: { uri: path, line: one.line } },
        });
      } else printed.push(`line ${String(one.line)}: ${message}`);
    }
  }
  return { printed, node: { id: path, name: path, location: { uri: path, line: 1 }, children } };
}

/** What a Calc file gets wrong: a line that is no let, print or check, or one that does not read. */
export function checkCalc(path: string, source: string): Problem[] {
  const names = new Map<string, Value>();
  const read = new Map(lines(source).map((one) => [one.line, one]));
  return source.split("\n").flatMap((raw, index): Problem[] => {
    const at = { uri: path, line: index + 1, column: 1 };
    const one = read.get(index + 1);
    if (one === undefined) {
      return raw.replace(/#.*/, "").trim() === ""
        ? []
        : [
            {
              severity: "error",
              message: "A Calc line starts with let, print or check",
              location: at,
              source: "calc",
            },
          ];
    }
    try {
      const value = evaluate(one.text, names);
      if (one.kind === "let" && one.name !== undefined) names.set(one.name, Number(value));
      return [];
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return [{ severity: "error", message, location: at, source: "calc" }];
    }
  });
}

/** Calc's checks as tests in the Tests view, read from the workspace by `read`. */
export function calcTests(read: (path: string) => string | undefined): TestProvider {
  return {
    matches: (path) => path.endsWith(".calc"),
    discover: (path, source) => ({
      id: path,
      name: path,
      location: { uri: path, line: 1 },
      children: lines(source)
        .filter((one) => one.kind === "check")
        .map((one) => ({
          id: `${path}#${String(one.line)}`,
          name: one.text,
          status: "queued" as const,
          location: { uri: path, line: one.line },
        })),
    }),
    run: async (path) => run(path, read(path) ?? "").node,
  };
}

import { ansi, stripAnsi, toCrlf } from "./ansi.ts";
import type {
  RawModeHandler,
  ShellCommand,
  ShellCommandContext,
  ShellFS,
  ShellFSEntry,
  TerminalBackend,
  TerminalIO,
  VirtualShellOptions,
} from "./types.ts";

/** Minimal reactive virtual filesystem shape, structurally compatible with `VirtualFs` from `@barqjs/arc-workbench`. */
export interface VirtualFsLike {
  read(path: string): string | undefined;
  write(path: string, content: string): void;
  exists(path: string): boolean;
  entry(path: string): ShellFSEntry | undefined;
  list(dir?: string): ShellFSEntry[];
  mkdir(path: string): void;
  remove(path: string): void;
  move(from: string, to: string): void;
  files(): string[];
}

/** Bridges a reactive `VirtualFs` directly into `ShellFS`. */
export function virtualFsToShellFS(vfs: VirtualFsLike): ShellFS {
  return {
    read: (path) => vfs.read(path),
    write: (path, content) => vfs.write(path, content),
    exists: (path) => (path === "" ? true : vfs.exists(path)),
    isDir: (path) => (path === "" ? true : vfs.entry(path)?.kind === "folder"),
    list: (dir) => vfs.list(dir),
    mkdir: (path) => vfs.mkdir(path),
    remove: (path) => vfs.remove(path),
    move: (from, to) => vfs.move(from, to),
    files: () => vfs.files(),
  };
}

/** Resolves a POSIX path against `cwd` (`""` = workspace root). */
export function resolveShellPath(cwd: string, target: string): string {
  const trimmed = target.trim();
  if (trimmed === "" || trimmed === ".") return cwd;
  if (trimmed === "/" || trimmed === "~") return "";
  const isAbs = trimmed.startsWith("/") || trimmed.startsWith("~/");
  const stripped = trimmed.startsWith("~/") ? trimmed.slice(2) : trimmed;
  const parts = (isAbs ? stripped : cwd ? `${cwd}/${stripped}` : stripped).split("/");
  const stack: string[] = [];
  for (const part of parts) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return stack.join("/");
}

export interface ShellRedirect {
  mode: "overwrite" | "append";
  target: string;
}

export interface ParsedCommand {
  argv: string[];
  rawArgs: string;
  redirect?: ShellRedirect;
}

export interface ParsedPipeline {
  commands: ParsedCommand[];
  connector: "then" | "and" | "or" | null;
}

type Token =
  | { kind: "word"; value: string }
  | { kind: "op"; value: "|" | "&&" | "||" | ";" | ">" | ">>" };

function expandVars(input: string, env: Record<string, string>): string {
  return input.replace(
    /\$\{([A-Za-z_][A-Za-z0-9_]*)\}|\$([A-Za-z_][A-Za-z0-9_]*|\?)/g,
    (_, braced, bare) => {
      const key = (braced ?? bare) as string;
      return env[key] ?? "";
    },
  );
}

/** Tokenizes a shell command line with quotes, backslash escapes, env vars, pipes, and redirects. */
export function tokenizeShellLine(line: string, env: Record<string, string>): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const len = line.length;

  while (i < len) {
    const ch = line[i]!;
    if (ch === " " || ch === "\t") {
      i++;
      continue;
    }
    if (ch === "#") break;

    if (ch === "|" && line[i + 1] === "|") {
      tokens.push({ kind: "op", value: "||" });
      i += 2;
      continue;
    }
    if (ch === "&" && line[i + 1] === "&") {
      tokens.push({ kind: "op", value: "&&" });
      i += 2;
      continue;
    }
    if (ch === ">" && line[i + 1] === ">") {
      tokens.push({ kind: "op", value: ">>" });
      i += 2;
      continue;
    }
    if (ch === "|" || ch === ";" || ch === ">") {
      tokens.push({ kind: "op", value: ch });
      i++;
      continue;
    }

    let word = "";
    while (i < len) {
      const c = line[i]!;
      if (
        c === " " ||
        c === "\t" ||
        c === "|" ||
        c === ";" ||
        c === ">" ||
        (c === "&" && line[i + 1] === "&")
      ) {
        break;
      }
      if (c === "'") {
        i++;
        while (i < len && line[i] !== "'") {
          word += line[i++];
        }
        if (i < len) i++;
      } else if (c === '"') {
        i++;
        let buf = "";
        while (i < len && line[i] !== '"') {
          if (line[i] === "\\" && i + 1 < len) {
            const next = line[i + 1]!;
            if (next === '"' || next === "\\" || next === "$") {
              buf += next;
              i += 2;
              continue;
            }
            if (next === "n") {
              buf += "\n";
              i += 2;
              continue;
            }
            if (next === "t") {
              buf += "\t";
              i += 2;
              continue;
            }
          }
          buf += line[i++];
        }
        if (i < len) i++;
        word += expandVars(buf, env);
      } else if (c === "\\" && i + 1 < len) {
        word += line[i + 1]!;
        i += 2;
      } else {
        let plain = "";
        while (
          i < len &&
          line[i] !== " " &&
          line[i] !== "\t" &&
          line[i] !== "'" &&
          line[i] !== '"' &&
          line[i] !== "\\" &&
          line[i] !== "|" &&
          line[i] !== ";" &&
          line[i] !== ">" &&
          !(line[i] === "&" && line[i + 1] === "&")
        ) {
          plain += line[i++];
        }
        word += expandVars(plain, env);
      }
    }
    tokens.push({ kind: "word", value: word });
  }
  return tokens;
}

/** Parses a shell line into chained pipelines (`;`, `&&`, `||`, `|`, `>`, `>>`). */
export function parseShellLine(line: string, env: Record<string, string>): ParsedPipeline[] {
  const tokens = tokenizeShellLine(line, env);
  if (tokens.length === 0) return [];

  const pipelines: ParsedPipeline[] = [];
  let commands: ParsedCommand[] = [];
  let argv: string[] = [];
  let redirect: ParsedCommand["redirect"];

  function flushCmd(): void {
    if (argv.length > 0) {
      commands.push({ argv, rawArgs: argv.slice(1).join(" "), redirect });
    }
    argv = [];
    redirect = undefined;
  }

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    if (tok.kind === "word") {
      argv.push(tok.value);
    } else if (tok.value === "|") {
      flushCmd();
    } else if (tok.value === ">" || tok.value === ">>") {
      const target = tokens[i + 1];
      if (target && target.kind === "word") {
        redirect = { mode: tok.value === ">>" ? "append" : "overwrite", target: target.value };
        i++;
      }
    } else {
      flushCmd();
      if (commands.length > 0) {
        const connector = tok.value === "&&" ? "and" : tok.value === "||" ? "or" : "then";
        pipelines.push({ commands, connector });
        commands = [];
      }
    }
  }
  flushCmd();
  if (commands.length > 0) {
    pipelines.push({ commands, connector: null });
  }
  return pipelines;
}

function commonPrefix(values: readonly string[]): string {
  if (values.length === 0) return "";
  let prefix = values[0]!;
  for (let i = 1; i < values.length; i++) {
    const item = values[i]!;
    let j = 0;
    while (j < prefix.length && j < item.length && prefix[j] === item[j]) j++;
    prefix = prefix.slice(0, j);
    if (prefix === "") break;
  }
  return prefix;
}

function completePath(fs: ShellFS, cwd: string, rawPrefix: string): string[] {
  const lastSlash = rawPrefix.lastIndexOf("/");
  const dirPart = lastSlash === -1 ? "" : rawPrefix.slice(0, lastSlash + 1);
  const namePart = lastSlash === -1 ? rawPrefix : rawPrefix.slice(lastSlash + 1);
  const resolvedDir = resolveShellPath(cwd, dirPart === "" ? "." : dirPart);
  if (!fs.isDir(resolvedDir)) return [];
  const entries = fs.list(resolvedDir);
  return entries
    .filter((entry) => entry.name.startsWith(namePart))
    .map((entry) => `${dirPart}${entry.name}${entry.kind === "folder" ? "/" : ""}`);
}

interface PathCompletionTarget {
  current: string;
  cwd: string;
  fs: ShellFS;
}

interface SingleExecResult {
  exitCode: number;
  captured: string;
}

function createBuiltinCommands(
  getAllCommands: () => Record<string, ShellCommand>,
  getHistory: () => readonly string[],
): Record<string, ShellCommand> {
  function pathComplete({ current, cwd, fs }: PathCompletionTarget): string[] {
    return completePath(fs, cwd, current);
  }

  return {
    help: {
      description: "List available commands or show usage for a command",
      usage: "help [command]",
      run({ args, stdout, stderr }) {
        const all = getAllCommands();
        if (args[0]) {
          const cmd = all[args[0]];
          if (!cmd) {
            stderr(`help: unknown command '${args[0]}'\n`);
            return 1;
          }
          stdout(`${ansi.bold(args[0])} — ${cmd.description}\n`);
          if (cmd.usage) stdout(`  usage: ${cmd.usage}\n`);
          return 0;
        }
        const names = Object.keys(all).toSorted();
        const width = Math.max(...names.map((n) => n.length), 8) + 2;
        stdout(`${ansi.bold("Available commands:")}\n`);
        for (const name of names) {
          stdout(`  ${ansi.cyan(name.padEnd(width))}${all[name]!.description}\n`);
        }
        return 0;
      },
    },
    clear: {
      description: "Clear the terminal screen",
      run({ io }) {
        io.clear();
        return 0;
      },
    },
    pwd: {
      description: "Print current working directory",
      run({ cwd, stdout }) {
        stdout(`/${cwd}\n`);
        return 0;
      },
    },
    cd: {
      description: "Change working directory",
      usage: "cd [dir]",
      complete: pathComplete,
      run({ args, cwd, fs, setCwd, stderr }) {
        const target = args[0] ? resolveShellPath(cwd, args[0]) : "";
        if (!fs.exists(target)) {
          stderr(`cd: no such file or directory: ${args[0]}\n`);
          return 1;
        }
        if (!fs.isDir(target)) {
          stderr(`cd: not a directory: ${args[0]}\n`);
          return 1;
        }
        setCwd(target);
        return 0;
      },
    },
    ls: {
      description: "List directory contents",
      usage: "ls [-la] [path]",
      complete: pathComplete,
      run({ args, cwd, fs, stdout, stderr }) {
        let long = false;
        let all = false;
        const targets: string[] = [];
        for (const a of args) {
          if (a.startsWith("-") && a.length > 1) {
            if (a.includes("l")) long = true;
            if (a.includes("a")) all = true;
          } else {
            targets.push(a);
          }
        }
        const paths = targets.length > 0 ? targets : ["."];
        let exitCode = 0;
        for (let idx = 0; idx < paths.length; idx++) {
          const raw = paths[idx]!;
          const resolved = resolveShellPath(cwd, raw);
          if (!fs.exists(resolved)) {
            stderr(`ls: cannot access '${raw}': No such file or directory\n`);
            exitCode = 1;
            continue;
          }
          if (!fs.isDir(resolved)) {
            const size = fs.read(resolved)?.length ?? 0;
            stdout(long ? `-rw-r--r--  ${String(size).padStart(7)}  ${raw}\n` : `${raw}\n`);
            continue;
          }
          if (paths.length > 1) {
            if (idx > 0) stdout("\n");
            stdout(`${raw}:\n`);
          }
          const entries = fs.list(resolved).filter((e) => all || !e.name.startsWith("."));
          if (long) {
            for (const entry of entries) {
              const mode = entry.kind === "folder" ? "drwxr-xr-x" : "-rw-r--r--";
              const size = entry.kind === "folder" ? 0 : (fs.read(entry.path)?.length ?? 0);
              const label =
                entry.kind === "folder" ? ansi.blue(ansi.bold(`${entry.name}/`)) : entry.name;
              stdout(`${mode}  ${String(size).padStart(7)}  ${label}\n`);
            }
          } else if (entries.length > 0) {
            const formatted = entries.map((e) =>
              e.kind === "folder" ? ansi.blue(ansi.bold(`${e.name}/`)) : e.name,
            );
            stdout(`${formatted.join("  ")}\n`);
          }
        }
        return exitCode;
      },
    },
    cat: {
      description: "Print file contents or standard input",
      usage: "cat [file...]",
      complete: pathComplete,
      run({ args, stdin, cwd, fs, stdout, stderr }) {
        if (args.length === 0) {
          if (stdin) stdout(stdin.endsWith("\n") ? stdin : `${stdin}\n`);
          return 0;
        }
        let code = 0;
        for (const raw of args) {
          const resolved = resolveShellPath(cwd, raw);
          if (!fs.exists(resolved)) {
            stderr(`cat: ${raw}: No such file or directory\n`);
            code = 1;
          } else if (fs.isDir(resolved)) {
            stderr(`cat: ${raw}: Is a directory\n`);
            code = 1;
          } else {
            const content = fs.read(resolved) ?? "";
            stdout(content.endsWith("\n") || content === "" ? content : `${content}\n`);
          }
        }
        return code;
      },
    },
    echo: {
      description: "Display a line of text",
      usage: "echo [-n] [text...]",
      run({ args, stdout }) {
        if (args[0] === "-n") {
          stdout(args.slice(1).join(" "));
        } else {
          stdout(`${args.join(" ")}\n`);
        }
        return 0;
      },
    },
    mkdir: {
      description: "Create directories",
      usage: "mkdir [-p] <dir...>",
      complete: pathComplete,
      run({ args, cwd, fs, stderr }) {
        const dirs = args.filter((a) => !a.startsWith("-"));
        if (dirs.length === 0) {
          stderr("mkdir: missing operand\n");
          return 1;
        }
        for (const raw of dirs) {
          const resolved = resolveShellPath(cwd, raw);
          if (!resolved) continue;
          try {
            fs.mkdir(resolved);
          } catch (err) {
            stderr(`mkdir: ${raw}: ${err instanceof Error ? err.message : String(err)}\n`);
            return 1;
          }
        }
        return 0;
      },
    },
    touch: {
      description: "Create empty file(s) if missing",
      usage: "touch <file...>",
      complete: pathComplete,
      run({ args, cwd, fs, stderr }) {
        if (args.length === 0) {
          stderr("touch: missing file operand\n");
          return 1;
        }
        for (const raw of args) {
          const resolved = resolveShellPath(cwd, raw);
          if (!resolved) continue;
          if (!fs.exists(resolved)) {
            fs.write(resolved, "");
          }
        }
        return 0;
      },
    },
    rm: {
      description: "Remove files or directories",
      usage: "rm [-rf] <path...>",
      complete: pathComplete,
      run({ args, cwd, fs, stderr }) {
        let recursive = false;
        let force = false;
        const targets: string[] = [];
        for (const a of args) {
          if (a.startsWith("-") && a.length > 1) {
            if (a.includes("r") || a.includes("R")) recursive = true;
            if (a.includes("f")) force = true;
          } else {
            targets.push(a);
          }
        }
        if (targets.length === 0) {
          stderr("rm: missing operand\n");
          return 1;
        }
        let code = 0;
        for (const raw of targets) {
          const resolved = resolveShellPath(cwd, raw);
          if (!resolved) {
            stderr("rm: refusing to remove workspace root\n");
            code = 1;
            continue;
          }
          if (!fs.exists(resolved)) {
            if (!force) {
              stderr(`rm: cannot remove '${raw}': No such file or directory\n`);
              code = 1;
            }
            continue;
          }
          if (fs.isDir(resolved) && !recursive) {
            stderr(`rm: cannot remove '${raw}': Is a directory (use -r)\n`);
            code = 1;
            continue;
          }
          fs.remove(resolved);
        }
        return code;
      },
    },
    cp: {
      description: "Copy a file",
      usage: "cp <source> <dest>",
      complete: pathComplete,
      run({ args, cwd, fs, stderr }) {
        if (args.length < 2) {
          stderr("cp: missing file operand\n");
          return 1;
        }
        const src = resolveShellPath(cwd, args[0]!);
        let dest = resolveShellPath(cwd, args[1]!);
        const content = fs.read(src);
        if (content === undefined) {
          stderr(`cp: cannot stat '${args[0]}': No such file\n`);
          return 1;
        }
        if (fs.isDir(dest)) {
          const base = src.slice(src.lastIndexOf("/") + 1);
          dest = dest ? `${dest}/${base}` : base;
        }
        fs.write(dest, content);
        return 0;
      },
    },
    mv: {
      description: "Move or rename a file or directory",
      usage: "mv <source> <dest>",
      complete: pathComplete,
      run({ args, cwd, fs, stderr }) {
        if (args.length < 2) {
          stderr("mv: missing file operand\n");
          return 1;
        }
        const src = resolveShellPath(cwd, args[0]!);
        let dest = resolveShellPath(cwd, args[1]!);
        if (!fs.exists(src)) {
          stderr(`mv: cannot stat '${args[0]}': No such file or directory\n`);
          return 1;
        }
        if (fs.isDir(dest)) {
          const base = src.slice(src.lastIndexOf("/") + 1);
          dest = dest ? `${dest}/${base}` : base;
        }
        try {
          fs.move(src, dest);
          return 0;
        } catch (err) {
          stderr(`mv: ${err instanceof Error ? err.message : String(err)}\n`);
          return 1;
        }
      },
    },
    grep: {
      description: "Search lines matching a pattern",
      usage: "grep [-in] <pattern> [file...]",
      complete: pathComplete,
      run({ args, stdin, cwd, fs, stdout, stderr }) {
        let ignoreCase = false;
        let lineNumbers = false;
        const positional: string[] = [];
        for (const a of args) {
          if (a.startsWith("-") && a.length > 1) {
            if (a.includes("i")) ignoreCase = true;
            if (a.includes("n")) lineNumbers = true;
          } else {
            positional.push(a);
          }
        }
        const pattern = positional[0];
        if (!pattern) {
          stderr("grep: missing pattern\n");
          return 2;
        }
        let regex: RegExp;
        try {
          regex = new RegExp(pattern, ignoreCase ? "i" : "");
        } catch (err) {
          stderr(`grep: invalid pattern: ${err instanceof Error ? err.message : String(err)}\n`);
          return 2;
        }
        const targets = positional.slice(1);
        let matched = false;
        function searchText(text: string, prefix?: string): void {
          const lines = text.split("\n");
          for (let i = 0; i < lines.length; i++) {
            const line = lines[i]!;
            if (regex.test(line)) {
              matched = true;
              const p = prefix ? `${ansi.magenta(prefix)}:` : "";
              const n = lineNumbers ? `${ansi.green(String(i + 1))}:` : "";
              stdout(`${p}${n}${line}\n`);
            }
          }
        }
        if (targets.length === 0) {
          searchText(stdin);
        } else {
          for (const raw of targets) {
            const resolved = resolveShellPath(cwd, raw);
            const content = fs.read(resolved);
            if (content === undefined) {
              stderr(`grep: ${raw}: No such file\n`);
              continue;
            }
            searchText(content, targets.length > 1 ? raw : undefined);
          }
        }
        return matched ? 0 : 1;
      },
    },
    head: {
      description: "Output the first lines of a file or stdin",
      usage: "head [-n count] [file]",
      complete: pathComplete,
      run({ args, stdin, cwd, fs, stdout, stderr }) {
        let count = 10;
        let file: string | undefined;
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === "-n" && args[i + 1]) {
            count = Math.max(0, Number(args[++i]) || 10);
          } else if (a.startsWith("-n")) {
            count = Math.max(0, Number(a.slice(2)) || 10);
          } else {
            file = a;
          }
        }
        const text = file ? fs.read(resolveShellPath(cwd, file)) : stdin;
        if (text === undefined) {
          stderr(`head: ${file}: No such file\n`);
          return 1;
        }
        const lines = text.split("\n").slice(0, count);
        stdout(`${lines.join("\n")}\n`);
        return 0;
      },
    },
    tail: {
      description: "Output the last lines of a file or stdin",
      usage: "tail [-n count] [file]",
      complete: pathComplete,
      run({ args, stdin, cwd, fs, stdout, stderr }) {
        let count = 10;
        let file: string | undefined;
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a === "-n" && args[i + 1]) {
            count = Math.max(0, Number(args[++i]) || 10);
          } else if (a.startsWith("-n")) {
            count = Math.max(0, Number(a.slice(2)) || 10);
          } else {
            file = a;
          }
        }
        const text = file ? fs.read(resolveShellPath(cwd, file)) : stdin;
        if (text === undefined) {
          stderr(`tail: ${file}: No such file\n`);
          return 1;
        }
        const allLines = text.endsWith("\n") ? text.slice(0, -1).split("\n") : text.split("\n");
        const lines = allLines.slice(-count);
        stdout(`${lines.join("\n")}\n`);
        return 0;
      },
    },
    wc: {
      description: "Print line, word, and byte counts",
      usage: "wc [-lwc] [file...]",
      complete: pathComplete,
      run({ args, stdin, cwd, fs, stdout, stderr }) {
        const flags = new Set<string>();
        const files: string[] = [];
        for (const a of args) {
          if (a.startsWith("-") && a.length > 1) {
            for (const ch of a.slice(1)) flags.add(ch);
          } else {
            files.push(a);
          }
        }
        const showAll = flags.size === 0;
        function format(text: string, label?: string): void {
          const lines = text === "" ? 0 : (text.match(/\n/g)?.length ?? 0);
          const words = text.trim() === "" ? 0 : text.trim().split(/\s+/).length;
          const bytes = new TextEncoder().encode(text).length;
          const cols: string[] = [];
          if (showAll || flags.has("l")) cols.push(String(lines).padStart(6));
          if (showAll || flags.has("w")) cols.push(String(words).padStart(6));
          if (showAll || flags.has("c")) cols.push(String(bytes).padStart(6));
          stdout(`${cols.join(" ")}${label ? ` ${label}` : ""}\n`);
        }
        if (files.length === 0) {
          format(stdin);
          return 0;
        }
        for (const raw of files) {
          const content = fs.read(resolveShellPath(cwd, raw));
          if (content === undefined) {
            stderr(`wc: ${raw}: No such file\n`);
            return 1;
          }
          format(content, raw);
        }
        return 0;
      },
    },
    find: {
      description: "List all files under a directory",
      usage: "find [dir] [-name pattern]",
      complete: pathComplete,
      run({ args, cwd, fs, stdout }) {
        let root = cwd;
        let nameGlob: string | undefined;
        for (let i = 0; i < args.length; i++) {
          if (args[i] === "-name" && args[i + 1]) {
            nameGlob = args[++i];
          } else if (!args[i]!.startsWith("-")) {
            root = resolveShellPath(cwd, args[i]!);
          }
        }
        const regex = nameGlob
          ? new RegExp(
              `^${nameGlob
                .replace(/[.+^${}()|[\]\\]/g, "\\$&")
                .replace(/\*/g, ".*")
                .replace(/\?/g, ".")}$`,
            )
          : null;
        const prefix = root ? `${root}/` : "";
        for (const path of fs.files()) {
          if (prefix && !path.startsWith(prefix)) continue;
          const base = path.slice(path.lastIndexOf("/") + 1);
          if (regex && !regex.test(base)) continue;
          stdout(`${prefix ? path.slice(prefix.length) : path}\n`);
        }
        return 0;
      },
    },
    tree: {
      description: "Display workspace directory tree",
      usage: "tree [dir]",
      complete: pathComplete,
      run({ args, cwd, fs, stdout }) {
        const root = args[0] ? resolveShellPath(cwd, args[0]) : cwd;
        stdout(`${ansi.blue(ansi.bold(root ? `/${root}` : "."))}\n`);
        function walk(dir: string, indent: string): void {
          const entries = fs.list(dir);
          entries.forEach((entry, idx) => {
            const last = idx === entries.length - 1;
            const branch = last ? "└── " : "├── ";
            const label =
              entry.kind === "folder" ? ansi.blue(ansi.bold(`${entry.name}/`)) : entry.name;
            stdout(`${indent}${branch}${label}\n`);
            if (entry.kind === "folder") {
              walk(entry.path, `${indent}${last ? "    " : "│   "}`);
            }
          });
        }
        walk(root, "");
        return 0;
      },
    },
    env: {
      description: "Print environment variables",
      run({ env, stdout }) {
        for (const [k, v] of Object.entries(env).toSorted(([a], [b]) => a.localeCompare(b))) {
          stdout(`${k}=${v}\n`);
        }
        return 0;
      },
    },
    export: {
      description: "Set environment variables",
      usage: "export KEY=VALUE",
      run({ args, env }) {
        for (const pair of args) {
          const eq = pair.indexOf("=");
          if (eq > 0) {
            env[pair.slice(0, eq)] = pair.slice(eq + 1);
          }
        }
        return 0;
      },
    },
    unset: {
      description: "Remove environment variables",
      usage: "unset KEY...",
      run({ args, env }) {
        for (const key of args) delete env[key];
        return 0;
      },
    },
    history: {
      description: "Show command history",
      run({ stdout }) {
        const items = getHistory();
        items.forEach((line, idx) => {
          stdout(`${String(idx + 1).padStart(4)}  ${line}\n`);
        });
        return 0;
      },
    },
    which: {
      description: "Locate a command",
      usage: "which <command>",
      run({ args, stdout, stderr }) {
        const all = getAllCommands();
        let code = 0;
        for (const name of args) {
          if (all[name]) {
            stdout(`/usr/bin/${name}\n`);
          } else {
            stderr(`${name} not found\n`);
            code = 1;
          }
        }
        return code;
      },
    },
    uname: {
      description: "Print virtual runtime information",
      run({ args, stdout }) {
        if (args.includes("-a")) {
          stdout("ArcShell wasm32 ghostty-vt browser\n");
        } else {
          stdout("ArcShell\n");
        }
        return 0;
      },
    },
    true: {
      description: "Return exit code 0",
      run: () => 0,
    },
    false: {
      description: "Return exit code 1",
      run: () => 1,
    },
  };
}

/**
 * Creates a full VT100 interactive virtual shell (`TerminalBackend`) with raw
 * line editing, command history, tab completion, pipelines, redirects, POSIX
 * coreutils over `ShellFS`, and extensible custom CLI commands.
 */
export function createVirtualShell(options: VirtualShellOptions): TerminalBackend {
  const maxHistory = options.maxHistory ?? 200;
  const user = options.user ?? "dev";
  const host = options.host ?? "workspace";
  let cwd = resolveShellPath("", options.cwd ?? "");
  let lastExitCode = 0;
  const env: Record<string, string> = {
    USER: user,
    HOME: "/",
    PWD: `/${cwd}`,
    TERM: "xterm-256color",
    SHELL: "/bin/arc-sh",
    "?": "0",
    ...options.env,
  };

  const history: string[] = [];
  let historyIndex = -1;
  let draft = "";
  let buffer = "";
  let cursor = 0;
  let runningAbort: AbortController | null = null;
  let rawHandler: RawModeHandler | null = null;
  let unsubData: (() => void) | undefined;
  let unsubResize: (() => void) | undefined;

  const builtins = createBuiltinCommands(
    () => commands,
    () => history,
  );
  const commands: Record<string, ShellCommand> = {
    ...builtins,
    ...options.commands,
  };

  function renderPrompt(): string {
    if (options.prompt) {
      return options.prompt({ cwd, lastExitCode, env });
    }
    const loc = cwd === "" ? "~" : `~/${cwd}`;
    const symbol = lastExitCode === 0 ? ansi.green("❯") : ansi.red("❯");
    return `${ansi.cyan(`${user}@${host}`)} ${ansi.blue(ansi.bold(loc))} ${symbol} `;
  }

  function redrawLine(io: TerminalIO): void {
    const prompt = renderPrompt();
    const back = buffer.length - cursor;
    const moveBack = back > 0 ? `\x1b[${back}D` : "";
    io.write(`\r\x1b[2K${prompt}${buffer}${moveBack}`);
  }

  function writePrompt(io: TerminalIO): void {
    buffer = "";
    cursor = 0;
    historyIndex = -1;
    draft = "";
    io.write(renderPrompt());
  }

  async function executeSingle(
    io: TerminalIO,
    cmd: ParsedCommand,
    stdin: string,
    captureStdout: boolean,
    signal: AbortSignal,
  ): Promise<SingleExecResult> {
    const name = cmd.argv[0]!;
    const handler = commands[name];
    if (!handler) {
      io.write(
        toCrlf(
          `${ansi.red(name)}: command not found. Type ${ansi.cyan("help")} for available commands.\n`,
        ),
      );
      return { exitCode: 127, captured: "" };
    }
    let captured = "";
    let outBatch = "";
    let errBatch = "";
    function flushBatches(): void {
      if (outBatch) {
        io.write(toCrlf(outBatch));
        outBatch = "";
      }
      if (errBatch) {
        io.write(toCrlf(ansi.red(errBatch)));
        errBatch = "";
      }
    }
    function stdout(text: string): void {
      if (captureStdout || cmd.redirect) {
        captured += text;
      } else {
        outBatch += text;
      }
    }
    function stderr(text: string): void {
      errBatch += text;
    }
    function enterRawMode(raw: RawModeHandler): Promise<number> {
      flushBatches();
      return new Promise<number>((resolve) => {
        rawHandler = raw;
        function exit(code = 0): void {
          if (rawHandler === raw) rawHandler = null;
          resolve(code);
        }
        void Promise.resolve(raw.onStart?.(exit)).catch((err: unknown) => {
          io.write(toCrlf(ansi.red(`${err instanceof Error ? err.message : String(err)}\n`)));
          exit(1);
        });
      });
    }
    const ctx: ShellCommandContext = {
      args: cmd.argv.slice(1),
      rawArgs: cmd.rawArgs,
      stdin,
      cwd,
      env,
      fs: options.fs,
      io,
      signal,
      stdout,
      stderr,
      setCwd(nextDir: string) {
        cwd = resolveShellPath("", nextDir);
        env.PWD = `/${cwd}`;
      },
      enterRawMode,
    };

    try {
      const code = (await handler.run(ctx)) ?? 0;
      flushBatches();
      const plainCaptured = captured ? stripAnsi(captured) : "";
      if (cmd.redirect) {
        const dest = resolveShellPath(cwd, cmd.redirect.target);
        if (cmd.redirect.mode === "append") {
          const prev = options.fs.read(dest) ?? "";
          options.fs.write(dest, prev + plainCaptured);
        } else {
          options.fs.write(dest, plainCaptured);
        }
        return { exitCode: code, captured: "" };
      }
      return { exitCode: code, captured: plainCaptured };
    } catch (err) {
      flushBatches();
      io.write(toCrlf(ansi.red(`${name}: ${err instanceof Error ? err.message : String(err)}\n`)));
      return { exitCode: 1, captured };
    }
  }

  async function runLine(io: TerminalIO, line: string): Promise<void> {
    const trimmed = line.trim();
    if (trimmed === "") {
      writePrompt(io);
      return;
    }
    if (history[history.length - 1] !== trimmed) {
      history.push(trimmed);
      if (history.length > maxHistory) history.shift();
    }

    const pipelines = parseShellLine(trimmed, env);
    const abort = new AbortController();
    runningAbort = abort;

    try {
      let prevConnector: ParsedPipeline["connector"] = null;
      for (const pipeline of pipelines) {
        if (abort.signal.aborted) break;
        if (prevConnector === "and" && lastExitCode !== 0) {
          prevConnector = pipeline.connector;
          continue;
        }
        if (prevConnector === "or" && lastExitCode === 0) {
          prevConnector = pipeline.connector;
          continue;
        }

        let pipeInput = "";
        for (let i = 0; i < pipeline.commands.length; i++) {
          if (abort.signal.aborted) break;
          const cmd = pipeline.commands[i]!;
          const isLast = i === pipeline.commands.length - 1;
          const result = await executeSingle(io, cmd, pipeInput, !isLast, abort.signal);
          lastExitCode = result.exitCode;
          env["?"] = String(lastExitCode);
          pipeInput = result.captured;
        }
        prevConnector = pipeline.connector;
      }
    } finally {
      runningAbort = null;
      writePrompt(io);
    }
  }

  function handleTab(io: TerminalIO): void {
    const before = buffer.slice(0, cursor);
    const after = buffer.slice(cursor);
    const parts = before.split(/\s+/);
    const isCommandPos = parts.length <= 1;
    const current = parts[parts.length - 1] ?? "";

    let candidates: string[] = [];
    if (isCommandPos) {
      candidates = Object.keys(commands)
        .filter((name) => name.startsWith(current))
        .toSorted();
    } else {
      const cmdName = parts[0] ?? "";
      const cmd = commands[cmdName];
      const args = parts.slice(1, -1);
      candidates = (
        cmd?.complete
          ? [...cmd.complete({ args, current, cwd, fs: options.fs })]
          : completePath(options.fs, cwd, current)
      ).toSorted();
    }

    if (candidates.length === 0) return;
    if (candidates.length === 1) {
      const match = candidates[0]!;
      const suffix = isCommandPos || !match.endsWith("/") ? " " : "";
      const replaced = before.slice(0, before.length - current.length) + match + suffix;
      buffer = replaced + after;
      cursor = replaced.length;
      redrawLine(io);
      return;
    }

    const prefix = commonPrefix(candidates);
    if (prefix.length > current.length) {
      const replaced = before.slice(0, before.length - current.length) + prefix;
      buffer = replaced + after;
      cursor = replaced.length;
      redrawLine(io);
      return;
    }

    io.write(`\r\n${candidates.join("  ")}\r\n`);
    redrawLine(io);
  }

  function handleShellInput(io: TerminalIO, data: string): void {
    if (rawHandler) {
      rawHandler.onData(data);
      return;
    }

    if (runningAbort) {
      if (data === "\x03") {
        io.write("^C\r\n");
        runningAbort.abort();
      }
      return;
    }

    // Strip bracketed paste wrappers if the terminal sent them.
    const clean = data.replaceAll("\x1b[200~", "").replaceAll("\x1b[201~", "");
    let i = 0;
    while (i < clean.length) {
      const ch = clean[i]!;

      // Escape sequences (arrow keys, Home/End, Delete, Alt+B/F).
      if (ch === "\x1b") {
        if (clean.startsWith("\x1b[A", i)) {
          if (history.length > 0) {
            if (historyIndex === -1) {
              draft = buffer;
              historyIndex = history.length - 1;
            } else if (historyIndex > 0) {
              historyIndex--;
            }
            buffer = history[historyIndex] ?? "";
            cursor = buffer.length;
            redrawLine(io);
          }
          i += 3;
          continue;
        }
        if (clean.startsWith("\x1b[B", i)) {
          if (historyIndex !== -1) {
            if (historyIndex < history.length - 1) {
              historyIndex++;
              buffer = history[historyIndex] ?? "";
            } else {
              historyIndex = -1;
              buffer = draft;
            }
            cursor = buffer.length;
            redrawLine(io);
          }
          i += 3;
          continue;
        }
        if (clean.startsWith("\x1b[C", i)) {
          if (cursor < buffer.length) {
            cursor++;
            io.write("\x1b[C");
          }
          i += 3;
          continue;
        }
        if (clean.startsWith("\x1b[D", i)) {
          if (cursor > 0) {
            cursor--;
            io.write("\x1b[D");
          }
          i += 3;
          continue;
        }
        if (clean.startsWith("\x1b[H", i) || clean.startsWith("\x1bOH", i)) {
          cursor = 0;
          redrawLine(io);
          i += 3;
          continue;
        }
        if (clean.startsWith("\x1b[F", i) || clean.startsWith("\x1bOF", i)) {
          cursor = buffer.length;
          redrawLine(io);
          i += 3;
          continue;
        }
        if (clean.startsWith("\x1b[3~", i)) {
          if (cursor < buffer.length) {
            buffer = buffer.slice(0, cursor) + buffer.slice(cursor + 1);
            redrawLine(io);
          }
          i += 4;
          continue;
        }
        if (clean[i + 1] === "b") {
          while (cursor > 0 && buffer[cursor - 1] === " ") cursor--;
          while (cursor > 0 && buffer[cursor - 1] !== " ") cursor--;
          redrawLine(io);
          i += 2;
          continue;
        }
        if (clean[i + 1] === "f") {
          while (cursor < buffer.length && buffer[cursor] === " ") cursor++;
          while (cursor < buffer.length && buffer[cursor] !== " ") cursor++;
          redrawLine(io);
          i += 2;
          continue;
        }
        // Ignore unknown escape sequence cleanly.
        i += 2;
        continue;
      }

      if (ch === "\r" || ch === "\n") {
        io.write("\r\n");
        const submitted = buffer;
        buffer = "";
        cursor = 0;
        void runLine(io, submitted);
        i++;
        continue;
      }

      if (ch === "\x03") {
        io.write("^C\r\n");
        writePrompt(io);
        i++;
        continue;
      }

      if (ch === "\x0c") {
        io.clear();
        redrawLine(io);
        i++;
        continue;
      }

      if (ch === "\x01") {
        cursor = 0;
        redrawLine(io);
        i++;
        continue;
      }

      if (ch === "\x05") {
        cursor = buffer.length;
        redrawLine(io);
        i++;
        continue;
      }

      if (ch === "\x15") {
        buffer = buffer.slice(cursor);
        cursor = 0;
        redrawLine(io);
        i++;
        continue;
      }

      if (ch === "\x0b") {
        buffer = buffer.slice(0, cursor);
        redrawLine(io);
        i++;
        continue;
      }

      if (ch === "\x17") {
        const before = buffer.slice(0, cursor);
        const trimmedRight = before.replace(/\s+$/, "");
        const prevSpace = trimmedRight.lastIndexOf(" ");
        const nextCursor = prevSpace === -1 ? 0 : prevSpace + 1;
        buffer = buffer.slice(0, nextCursor) + buffer.slice(cursor);
        cursor = nextCursor;
        redrawLine(io);
        i++;
        continue;
      }

      if (ch === "\t") {
        handleTab(io);
        i++;
        continue;
      }

      if (ch === "\x7f" || ch === "\b") {
        if (cursor > 0) {
          buffer = buffer.slice(0, cursor - 1) + buffer.slice(cursor);
          cursor--;
          redrawLine(io);
        }
        i++;
        continue;
      }

      if (ch >= " ") {
        buffer = buffer.slice(0, cursor) + ch + buffer.slice(cursor);
        cursor++;
        if (cursor === buffer.length) {
          io.write(ch);
        } else {
          redrawLine(io);
        }
      }
      i++;
    }
  }

  return {
    name: "virtual-shell",
    start(io) {
      if (options.banner) {
        io.write(toCrlf(options.banner.endsWith("\n") ? options.banner : `${options.banner}\n`));
      }
      writePrompt(io);
      unsubData = io.onData((data) => handleShellInput(io, data));
      unsubResize = io.onResize(({ cols, rows }) => {
        rawHandler?.onResize?.(cols, rows);
      });
    },
    resize(cols, rows) {
      rawHandler?.onResize?.(cols, rows);
    },
    dispose() {
      runningAbort?.abort();
      unsubData?.();
      unsubResize?.();
      rawHandler = null;
    },
  };
}

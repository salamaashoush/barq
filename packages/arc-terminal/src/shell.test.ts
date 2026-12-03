import { describe, expect, test } from "bun:test";

import { virtualFs } from "@barqjs/arc-workbench";
import { stripAnsi } from "./ansi.ts";
import {
  createVirtualShell,
  parseShellLine,
  resolveShellPath,
  virtualFsToShellFS,
} from "./shell.ts";
import { readArcTerminalTheme } from "./theme.ts";
import type { TerminalDimensions, TerminalIO } from "./types.ts";
import { isUnkernelSupported } from "./unkernel.ts";

function mockTerminalIO() {
  let output = "";
  const dataListeners = new Set<(data: string) => void>();
  const resizeListeners = new Set<(dims: TerminalDimensions) => void>();

  const io: TerminalIO = {
    write(data) {
      output += typeof data === "string" ? data : new TextDecoder().decode(data);
    },
    writeln(line = "") {
      output += `${line}\r\n`;
    },
    clear() {
      output = "";
    },
    onData(listener) {
      dataListeners.add(listener);
      return () => dataListeners.delete(listener);
    },
    onResize(listener) {
      resizeListeners.add(listener);
      return () => resizeListeners.delete(listener);
    },
    getDimensions() {
      return { cols: 80, rows: 24 };
    },
  };

  return {
    io,
    send(data: string) {
      for (const fn of dataListeners) fn(data);
    },
    text() {
      return stripAnsi(output);
    },
    resetOutput() {
      output = "";
    },
  };
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 10));
}

describe("terminal/shell parser & paths", () => {
  test("resolveShellPath handles relative, parent, home, and root paths", () => {
    expect(resolveShellPath("", ".")).toBe("");
    expect(resolveShellPath("src", "../tests/a.repl")).toBe("tests/a.repl");
    expect(resolveShellPath("a/b", "/root/file")).toBe("root/file");
    expect(resolveShellPath("a/b", "~/notes.txt")).toBe("notes.txt");
    expect(resolveShellPath("a", "../../..")).toBe("");
  });

  test("parseShellLine handles quotes, env vars, pipes, connectors, and redirects", () => {
    const parsed = parseShellLine(`echo "hello $USER" | grep -i 'hello' > out.txt && cat out.txt`, {
      USER: "alice",
    });
    expect(parsed).toHaveLength(2);
    expect(parsed[0]!.connector).toBe("and");
    expect(parsed[0]!.commands).toHaveLength(2);
    expect(parsed[0]!.commands[0]!.argv).toEqual(["echo", "hello alice"]);
    expect(parsed[0]!.commands[1]!.argv).toEqual(["grep", "-i", "hello"]);
    expect(parsed[0]!.commands[1]!.redirect).toEqual({ mode: "overwrite", target: "out.txt" });
    expect(parsed[1]!.commands[0]!.argv).toEqual(["cat", "out.txt"]);
  });
});

describe("terminal/virtual shell", () => {
  test("executes POSIX coreutils, pipes, redirects, and syncs with VirtualFs", async () => {
    const vfs = virtualFs({
      "token.pact": "(module token GOV\n  (defcap GOV () true))\n",
      tests: {
        "token.repl": '(load "../token.pact")\n',
      },
    });
    const shell = createVirtualShell({ fs: virtualFsToShellFS(vfs) });
    const mock = mockTerminalIO();
    await shell.start(mock.io);

    mock.resetOutput();
    mock.send("ls\r");
    await flush();
    expect(mock.text()).toContain("tests/");
    expect(mock.text()).toContain("token.pact");

    mock.resetOutput();
    mock.send("cat token.pact | grep -n defcap > hits.txt && cat hits.txt\r");
    await flush();
    expect(vfs.read("hits.txt")).toContain("2:  (defcap GOV () true)");
    expect(mock.text()).toContain("defcap GOV");

    mock.resetOutput();
    mock.send("cd tests && pwd\r");
    await flush();
    expect(mock.text()).toContain("/tests");

    mock.resetOutput();
    mock.send("mkdir sub && touch sub/a.txt && mv sub/a.txt sub/b.txt && rm -r sub\r");
    await flush();
    expect(vfs.exists("tests/sub")).toBe(false);

    shell.dispose?.();
  });

  test("supports line editing, command history, tab completion, and raw-mode sub-shells", async () => {
    const vfs = virtualFs({ "alpha.pact": "(+ 1 2)\n" });
    const shell = createVirtualShell({
      fs: virtualFsToShellFS(vfs),
      commands: {
        repl: {
          description: "Enter mock raw-mode sub-shell",
          async run({ io, enterRawMode }) {
            return enterRawMode({
              onStart() {
                io.write("repl> ");
              },
              onData(data) {
                if (data === "\x04") {
                  io.writeln("bye");
                  // handled via exit stored below
                }
              },
            });
          },
        },
        ping: {
          description: "Interactive ping sub-shell",
          async run({ io, enterRawMode }) {
            let stop: ((code?: number) => void) | undefined;
            return enterRawMode({
              onStart(exit) {
                stop = exit;
                io.write("ping> ");
              },
              onData(data) {
                if (data === "q") {
                  io.writeln("quit");
                  stop?.(0);
                } else {
                  io.write(`got:${data}`);
                }
              },
            });
          },
        },
      },
    });
    const mock = mockTerminalIO();
    await shell.start(mock.io);

    // Tab completion on file path
    mock.resetOutput();
    mock.send("cat alp\t\r");
    await flush();
    expect(mock.text()).toContain("(+ 1 2)");

    // Up-arrow history recalls previous command
    mock.resetOutput();
    mock.send("\x1b[A\r");
    await flush();
    expect(mock.text()).toContain("(+ 1 2)");

    // Interactive raw-mode sub-shell takes over input and returns cleanly to shell
    mock.resetOutput();
    mock.send("ping\r");
    await flush();
    expect(mock.text()).toContain("ping> ");
    mock.send("x");
    mock.send("q");
    await flush();
    expect(mock.text()).toContain("got:x");
    expect(mock.text()).toContain("quit");

    // Back in main shell
    mock.resetOutput();
    mock.send("echo back\r");
    await flush();
    expect(mock.text()).toContain("back");

    shell.dispose?.();
  });

  test("theme and unkernel capability helpers work safely outside browser DOM", () => {
    const theme = readArcTerminalTheme();
    expect(theme.background).toMatch(/^#[0-9a-f]{6}$/i);
    expect(theme.foreground).toMatch(/^#[0-9a-f]{6}$/i);
    const support = isUnkernelSupported();
    expect(typeof support.supported).toBe("boolean");
  });
});

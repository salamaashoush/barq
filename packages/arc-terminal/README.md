# @barqjs/arc-terminal

Interactive terminal emulator (`@wterm/dom`), in-memory virtual POSIX shell over reactive filesystems, and optional `unkernel` WebAssembly Linux VM runtime for `@barqjs/arc`.

`<Terminal />` renders cleanly during SSR, adopts `@wterm/dom` (DOM or WebGL renderer) on the client, syncs its ANSI 16-colour and chrome palette reactively with Arc's theme tokens, and plugs into any `TerminalBackend`—a local virtual shell, a WebSocket PTY, or a full Linux-in-WebAssembly guest.

## Installation

```bash
bun add @barqjs/arc-terminal
# or
npm install @barqjs/arc-terminal
```

### Peer Dependencies

```bash
bun add @barqjs/arc @barqjs/core @barqjs/css @barqjs/web
```

Optional peer dependency for booting a real Linux VM in the browser via `createUnkernelBackend`:

```bash
bun add unkernel
```

`@wterm/dom` is installed as a direct dependency.

## Quick Start

### Virtual POSIX Shell over a Reactive Workspace

```tsx
import { Terminal, createVirtualShell, virtualFsToShellFS } from "@barqjs/arc-terminal";
import { virtualFs } from "@barqjs/arc-workbench";

const fs = virtualFs({
  "README.md": "# Hello from Arc Terminal\n",
  src: {
    "index.ts": 'console.log("ready");\n',
  },
});

const shell = createVirtualShell({
  fs: virtualFsToShellFS(fs),
  banner: "Arc virtual workspace shell. Type `help` to list commands.",
  commands: {
    hello: {
      description: "Greet the caller",
      usage: "hello [name]",
      run({ args, stdout }) {
        stdout(`Hello, ${args[0] ?? "world"}!\n`);
        return 0;
      },
    },
  },
});

export function WorkspaceTerminal() {
  return <Terminal backend={shell} flush autoFocus />;
}
```

### Optional Browser Linux VM (`unkernel`)

```tsx
import {
  Terminal,
  createUnkernelBackend,
  isUnkernelSupported,
} from "@barqjs/arc-terminal";

export function LinuxTerminal() {
  const support = isUnkernelSupported();
  if (!support.supported) {
    return <p>{support.reason}</p>;
  }

  const backend = createUnkernelBackend({
    distro: "alpine",
    persist: true,
    runtime: () => import("unkernel/web"),
  });

  return <Terminal backend={backend} renderer="webgl" flush />;
}
```

## Components & Capabilities

- **`Terminal`**: Wraps `@wterm/dom` with `"dom"` (crisp native text, default) and `"webgl"` renderers, configurable `fontSize`, `fontFamily`, `cursorBlink`, `scrollback`, custom `theme` override, `flush` pane mode, `autoFocus`, `wasmUrl`, `onReady` (returning a `TerminalController` with `write`, `writeln`, `clear`, `reset`, `focus`, `fit`, `resize`, `getDimensions`, `getSelection`, `copySelection`), `onData`, `onResize`, `onTitleChange`, and `onError`.
- **Arc Theme Sync**: `readArcTerminalTheme`, `applyWtermTheme`, and `observeArcTerminalTheme` automatically map Arc's semantic surface and tone tokens into a `TerminalTheme` and track live theme changes.
- **Virtual POSIX Shell (`createVirtualShell`)**: Full VT100 line editing, command history (`maxHistory`), Tab path/command completion, `$VAR` / `${VAR}` / `$?` expansion, pipes (`|`), redirects (`>`, `>>`), boolean chaining (`&&`, `||`, `;`), interactive raw mode (`enterRawMode`), custom CLI `commands`, and 26 built-in coreutils (`help`, `clear`, `pwd`, `cd`, `ls`, `cat`, `echo`, `mkdir`, `touch`, `rm`, `cp`, `mv`, `grep`, `head`, `tail`, `wc`, `find`, `tree`, `env`, `export`, `unset`, `history`, `which`, `uname`, `true`, `false`). Use `virtualFsToShellFS` to bridge `@barqjs/arc-workbench`'s `virtualFs` directly into the shell.
- **Browser Linux VM (`createUnkernelBackend`)**: Runs official Alpine or Debian `.erofs` images (or zero-download `"base"` BusyBox) on `unkernel` (WebAssembly JSPI). Supports persistent IndexedDB ext4 storage (`kwdata`), Wisp TCP/IP networking + host `fetchRoutes` CORS mirrors, bidirectional 9p `/workspace` mounting against any `ShellFS`, host JS/Wasm commands at `/run/kw/bin/<name>`, and an imperative `UnkernelSessionHandle` (`exec`, `syncWorkspaceFile`, `removeWorkspaceFile`, `addCommand`, `write`, `stop`).
- **ANSI & Shell Parsing Utilities**: `ansi`, `stripAnsi`, `toCrlf`, `tokenizeShellLine`, `parseShellLine`, and `resolveShellPath`.

## Exports & Subpaths

Entry point: `@barqjs/arc-terminal`

| Category | Exports |
| --- | --- |
| Component & Theme | `Terminal`, `terminalStyles`, `applyWtermTheme`, `observeArcTerminalTheme`, `readArcTerminalTheme` |
| Virtual Shell | `createVirtualShell`, `virtualFsToShellFS`, `parseShellLine`, `tokenizeShellLine`, `resolveShellPath` |
| Unkernel Linux VM | `createUnkernelBackend`, `isUnkernelSupported`, `resolveUnkernelDistro`, `UNKERNEL_DISTRO_URLS`, `UNKERNEL_DEFAULT_WISP_SERVERS`, `UNKERNEL_DEFAULT_ROUTES`, `UNKERNEL_RELEASE_TAG` |
| ANSI Helpers | `ansi`, `stripAnsi`, `toCrlf` |
| Types | `TerminalProps`, `TerminalBackend`, `TerminalController`, `TerminalDimensions`, `TerminalIO`, `TerminalTheme`, `ShellFS`, `ShellFSEntry`, `ShellCommand`, `ShellCommandContext`, `ShellCompletionContext`, `RawModeHandler`, `VirtualFsLike`, `VirtualShellOptions`, `VirtualShellPromptState`, `ParsedCommand`, `ParsedPipeline`, `ShellRedirect`, `UnkernelBackendConfig`, `UnkernelBackendOptions`, `UnkernelDistroPreset`, `UnkernelExecOptions`, `UnkernelExecResult`, `UnkernelFetchRoute`, `UnkernelHostCommand`, `UnkernelHostCommandContext`, `UnkernelHostCommandExit`, `UnkernelHostCommandResult`, `UnkernelMountConfig`, `UnkernelMountFile`, `UnkernelNetOptions`, `UnkernelSessionHandle`, `UnkernelStatus`, `UnkernelSupport`, `UnkernelTTYFlags`, `UnkernelWebRuntime`, `UnkernelWorkspaceChange`, `UnkernelWorkspaceOptions` |

## Documentation & Links

- **Docs**: https://salamaashoush.github.io/barq/
- **Arc Gallery**: https://salamaashoush.github.io/barq/arc/
- **Repository**: https://github.com/salamaashoush/barq

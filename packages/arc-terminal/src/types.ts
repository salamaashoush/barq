/** Terminal grid dimensions in columns and rows. */
export interface TerminalDimensions {
  cols: number;
  rows: number;
}

/** Bidirectional terminal I/O channel exposed to any `TerminalBackend`. */
export interface TerminalIO {
  /** Write raw bytes or ANSI/UTF-8 text to the terminal screen. */
  write(data: string | Uint8Array): void;
  /** Write a line terminated with `\r\n`. */
  writeln(line?: string): void;
  /** Clear the terminal viewport and scrollback. */
  clear(): void;
  /** Subscribe to user input emitted by the terminal (keystrokes, pastes, escape sequences). */
  onData(listener: (data: string) => void): () => void;
  /** Subscribe to raw binary input emitted by the terminal (e.g. X10 mouse reports). */
  onBinary?(listener: (data: Uint8Array) => void): () => void;
  /** Subscribe to terminal column/row resize notifications. */
  onResize(listener: (dims: TerminalDimensions) => void): () => void;
  /** Current terminal grid dimensions. */
  getDimensions(): TerminalDimensions;
}

/**
 * Pluggable backend attached to a `<Terminal />` instance: a local virtual
 * shell, a WebSocket PTY, or a WebAssembly Linux VM (`unkernel`).
 */
export interface TerminalBackend {
  readonly name: string;
  start(io: TerminalIO): void | Promise<void>;
  resize?(cols: number, rows: number): void;
  dispose?(): void;
}

/** Imperative handle exposed via `<Terminal onReady={...} />`. */
export interface TerminalController {
  write(data: string | Uint8Array): void;
  writeln(line?: string): void;
  clear(): void;
  reset(): void;
  focus(): void;
  fit(): void;
  resize(cols: number, rows: number): void;
  getDimensions(): TerminalDimensions;
  getSelection(): string;
  copySelection(): Promise<boolean>;
}

/** Minimal filesystem contract consumed by `createVirtualShell`, `createUnkernelBackend`, and CLI tools. */
export interface ShellFSEntry {
  readonly name: string;
  readonly path: string;
  readonly kind: "file" | "folder";
}

export interface ShellFS {
  read(path: string): string | undefined;
  write(path: string, content: string): void;
  exists(path: string): boolean;
  isDir(path: string): boolean;
  list(dir: string): readonly ShellFSEntry[];
  mkdir(path: string): void;
  remove(path: string): void;
  move(from: string, to: string): void;
  files(): readonly string[];
}

/** Handler passed to `ctx.enterRawMode` for interactive sub-shells / REPLs. */
export interface RawModeHandler {
  onStart?(exit: (code?: number) => void): void | Promise<void>;
  onData(data: string): void;
  onResize?(cols: number, rows: number): void;
}

/** Execution context passed to every command registered in `createVirtualShell`. */
export interface ShellCommandContext {
  readonly args: readonly string[];
  readonly rawArgs: string;
  readonly stdin: string;
  readonly cwd: string;
  readonly env: Record<string, string>;
  readonly fs: ShellFS;
  readonly io: TerminalIO;
  readonly signal: AbortSignal;
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  readonly setCwd: (dir: string) => void;
  readonly enterRawMode: (handler: RawModeHandler) => Promise<number>;
}

export interface ShellCompletionContext {
  readonly args: readonly string[];
  readonly current: string;
  readonly cwd: string;
  readonly fs: ShellFS;
}

export interface ShellCommand {
  readonly description: string;
  readonly usage?: string;
  readonly complete?: (ctx: ShellCompletionContext) => readonly string[];
  run(ctx: ShellCommandContext): number | void | Promise<number | void>;
}

export interface VirtualShellPromptState {
  cwd: string;
  lastExitCode: number;
  env: Record<string, string>;
}

export interface VirtualShellOptions {
  /** Filesystem exposed to built-in POSIX commands and custom CLI tools. */
  fs: ShellFS;
  /** Custom commands (e.g. `pact`, `node`, `git`) layered on top of built-in coreutils. */
  commands?: Record<string, ShellCommand>;
  /** Initial working directory relative to workspace root (`""` = root). */
  cwd?: string;
  /** Prompt user/host label (`user@host` or custom builder). */
  user?: string;
  host?: string;
  /** Optional custom prompt formatter. */
  prompt?: (state: VirtualShellPromptState) => string;
  /** Banner written once when the shell starts. */
  banner?: string;
  /** Initial environment variables. */
  env?: Record<string, string>;
  /** Maximum command history entries retained. @default 200 */
  maxHistory?: number;
}

/** Library-agnostic ANSI 16-color + chrome palette for `<Terminal />`. */
export interface TerminalTheme {
  background?: string;
  foreground?: string;
  cursor?: string;
  cursorAccent?: string;
  selectionBackground?: string;
  selectionForeground?: string;
  black?: string;
  red?: string;
  green?: string;
  yellow?: string;
  blue?: string;
  magenta?: string;
  cyan?: string;
  white?: string;
  brightBlack?: string;
  brightRed?: string;
  brightGreen?: string;
  brightYellow?: string;
  brightBlue?: string;
  brightMagenta?: string;
  brightCyan?: string;
  brightWhite?: string;
}

export interface UnkernelSupport {
  readonly supported: boolean;
  readonly reason?: string;
}

/** Built-in unkernel distro presets or a custom `.erofs` image URL. */
export type UnkernelDistroPreset = "alpine" | "debian" | "base" | (string & {});

export type UnkernelStatus = "checking" | "booting" | "ready" | "exited" | "error";

/** File entry inside a host mount served to the Linux guest over 9p. */
export interface UnkernelMountFile {
  readonly content: string | Uint8Array;
  readonly mode?: number;
}

export interface UnkernelMountConfig {
  readonly files: Record<string, string | Uint8Array | UnkernelMountFile>;
  readonly readOnly?: boolean;
}

/** HTTP route answered by the browser host for plain-HTTP guest requests (port 80). */
export type UnkernelFetchRoute = string | ((req: Request) => Response | Promise<Response>);

/** Network configuration for the Linux guest TCP/IP stack. */
export interface UnkernelNetOptions {
  /** Wisp proxy server URLs (defaults to `wss://wisp.unkernel.dev:6680/`). */
  readonly wispServers?: readonly string[];
  /** Plain-HTTP hostname routes answered via host `fetch()` or custom handlers. */
  readonly routes?: Record<string, UnkernelFetchRoute>;
}

export interface UnkernelTTYFlags {
  readonly stdin: boolean;
  readonly stdout: boolean;
  readonly stderr: boolean;
}

/** Host command context provided by `unkernel`'s `/run/kw/bin/<name>` bridge. */
export interface UnkernelHostCommandContext {
  readonly name: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
  readonly cwd: string;
  readonly pid: number;
  readonly uid: number;
  readonly gid: number;
  readonly isTTY: UnkernelTTYFlags;
  readonly cols: number;
  readonly rows: number;
  readonly stdin: ReadableStream<Uint8Array>;
  readonly stdout: WritableStream<Uint8Array | string>;
  readonly stderr: WritableStream<Uint8Array | string>;
  readonly signal: AbortSignal;
}

export interface UnkernelHostCommandExit {
  exitCode?: number;
  signal?: string;
}

export type UnkernelHostCommandResult =
  | number
  | string
  | Uint8Array
  | UnkernelHostCommandExit
  | void;

export type UnkernelHostCommand = (
  ctx: UnkernelHostCommandContext,
) => UnkernelHostCommandResult | Promise<UnkernelHostCommandResult>;

/** Live change emitted when the Linux guest modifies a file inside the mounted workspace. */
export interface UnkernelWorkspaceChange {
  readonly type: "write" | "remove" | "mkdir" | "rename";
  readonly path: string;
  readonly content?: string;
  readonly from?: string;
}

/** How host workspace files are synchronized into the Linux guest. */
export type UnkernelWorkspaceSyncMode = "mount" | "atomic";

export interface UnkernelWorkspaceOptions {
  /** Guest path where the workspace is mounted. @default "/workspace" */
  readonly mountPath?: string;
  /** Host virtual filesystem kept in bidirectional sync with the Linux guest. */
  readonly fs: ShellFS;
  /**
   * Workspace sync strategy:
   * - `"mount"` (default): 9p `MemoryFs` bidirectional host mount.
   * - `"atomic"`: writes changed/snapshot files directly into the guest path via `exec`
   *   base64 staging + `mkdir -p` + atomic `mv`, bypassing 9p guest dcache staleness.
   * @default "mount"
   */
  readonly syncMode?: UnkernelWorkspaceSyncMode;
  /** Optional callback fired whenever the Linux guest mutates a file in the workspace. */
  readonly onGuestChange?: (change: UnkernelWorkspaceChange) => void;
}

export interface UnkernelExecOptions {
  cwd?: string;
  env?: Record<string, string>;
  user?: string;
  input?: string | Uint8Array;
}

export interface UnkernelExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  signal: string | null;
}

export interface UnkernelSpawnOptions {
  readonly cwd?: string;
  readonly env?: Record<string, string>;
  readonly user?: string;
  readonly pty?: boolean;
  readonly cols?: number;
  readonly rows?: number;
  readonly term?: string;
}

export interface UnkernelExitInfo {
  readonly code: number;
  readonly kind: string;
  readonly reason?: string;
}

export interface UnkernelStopOptions {
  readonly code?: number;
  readonly reason?: string;
}

export interface UnkernelStopResult {
  readonly code: number;
  readonly kind: string;
}

/** Structural subset of `unkernel`'s booted `KernelHandle` exposed for shared-VM hosts. */
export interface UnkernelKernelHandle {
  readonly exited: Promise<UnkernelExitInfo>;
  write(input: string | Uint8Array): void;
  onOutput(listener: (bytes: Uint8Array) => void): () => void;
  resize(cols: number, rows: number): void;
  exec(
    file: string,
    args?: readonly string[],
    opts?: UnkernelExecOptions,
  ): Promise<UnkernelExecResult>;
  spawn?(file?: string, args?: readonly string[], opts?: UnkernelSpawnOptions): Promise<unknown>;
  addCommand(name: string, handler: UnkernelHostCommand): Promise<void>;
  stop(res?: UnkernelStopOptions): Promise<UnkernelStopResult>;
}

/** Common fields shared across `unkernel` disk specs. */
export interface UnkernelDiskSpecCommon {
  readonly v?: number;
  readonly optional?: boolean;
}

/** HTTP Range-served block device image (e.g. a read-only toolchain ext4/erofs disk). */
export interface UnkernelHttpDiskSpec extends UnkernelDiskSpecCommon {
  readonly kind: "http";
  readonly url: string;
  readonly chunkSize?: number;
  readonly persist?: string;
  readonly readOnly?: boolean;
  readonly prefetch?: number | false;
}

/** Host file block device image (Node/Bun environments). */
export interface UnkernelFileDiskSpec extends UnkernelDiskSpecCommon {
  readonly kind: "file";
  readonly path: string;
  readonly readOnly?: boolean;
  readonly snapshot?: boolean;
}

/** Persistent IndexedDB / OPFS data disk spec. */
export interface UnkernelDataDiskSpec extends UnkernelDiskSpecCommon {
  readonly kind: "data";
  readonly template: Uint8Array | "bundled";
  readonly mode?: "persistent" | "snapshot";
  readonly backend?: "idb" | "opfs";
  readonly name?: string;
  readonly version?: string;
  readonly snapshotLimit?: number;
  readonly size?: number;
}

export type UnkernelDiskSpec = UnkernelHttpDiskSpec | UnkernelFileDiskSpec | UnkernelDataDiskSpec;

/** Either a declarative `unkernel` `DiskSpec` or a pre-built `BlockDevice` object. */
export type UnkernelDiskInput = UnkernelDiskSpec | object;

/** Imperative handle for a running `unkernel` Linux VM session. */
export interface UnkernelSessionHandle {
  /** Underlying booted `unkernel` `KernelHandle`, enabling multiple IDE services to share one VM. */
  readonly kernel: UnkernelKernelHandle;
  /** Execute a command inside the running Linux guest and capture stdout/stderr/exitCode. */
  exec(
    file: string,
    args?: readonly string[],
    opts?: UnkernelExecOptions,
  ): Promise<UnkernelExecResult>;
  /** Spawn a streaming PTY or piped subprocess inside the running Linux guest. */
  spawn(file?: string, args?: readonly string[], opts?: UnkernelSpawnOptions): Promise<unknown>;
  /** Push a host-side workspace file edit into the mounted guest filesystem. */
  syncWorkspaceFile(path: string, content: string): void;
  /** Remove a workspace file from the mounted guest filesystem. */
  removeWorkspaceFile(path: string): void;
  /**
   * Atomically flush workspace files (or an explicit binary-safe map of relative paths to
   * UTF-8 text or raw bytes) directly into the guest via `exec` base64 staging + `mkdir -p`
   * + atomic `mv`, bypassing 9p guest dcache staleness.
   */
  syncFiles(files?: ReadonlyMap<string, string | Uint8Array>): Promise<void>;
  /** Register an additional host command at `/run/kw/bin/<name>`. */
  addCommand(name: string, handler: UnkernelHostCommand): Promise<void>;
  /** Send raw text/bytes directly to the Linux console. */
  write(data: string | Uint8Array): void;
  /** Request a clean `poweroff` or forceful stop. */
  stop(): Promise<void>;
}

export interface UnkernelBackendOptions {
  /**
   * Distro preset (`"alpine"`, `"debian"`, `"base"`) or custom URL to a hosted
   * Linux `.erofs` image. @default "alpine"
   */
  readonly distro?: UnkernelDistroPreset;
  /** Optional custom URL for `unkernel.wasm`. */
  readonly kernel?: string;
  /** Guest memory size in MiB. @default 512 */
  readonly memoryMiB?: number;
  /** Run the kernel inside a Web Worker. @default false */
  readonly worker?: boolean;
  /**
   * Attach a persistent IndexedDB `kwdata` ext4 disk so installed packages and
   * `~/.local/bin` tools (`node`, `bun`, etc.) survive reloads. @default true
   */
  readonly persist?: boolean;
  /** IndexedDB data disk store name. @default "kwdata" */
  readonly dataDiskName?: string;
  /** Persistent data disk size in bytes (e.g. `512 * 1024 * 1024`). */
  readonly dataDiskSizeBytes?: number;
  /**
   * Additional block devices (`DiskSpec` or pre-built `BlockDevice`) attached to the Linux VM,
   * such as read-only HTTP toolchain ext4/erofs images so an IDE toolchain and terminal share one VM.
   */
  readonly disks?: readonly UnkernelDiskInput[];
  /**
   * Enable Linux TCP/IP networking via Wisp + CORS mirrors (`true` for defaults,
   * `false` for offline, or custom `UnkernelNetOptions`). @default true
   */
  readonly net?: boolean | UnkernelNetOptions;
  /** Mount and bidirectionally sync a `ShellFS` workspace into the Linux guest. */
  readonly workspace?: UnkernelWorkspaceOptions;
  /** Extra 9p host mounts (guest path -> mount config). */
  readonly mounts?: Record<string, UnkernelMountConfig>;
  /** Host JS/Wasm commands exposed in Linux at `/run/kw/bin/<name>`. */
  readonly commands?: Record<string, UnkernelHostCommand>;
  /** Shell commands sent automatically once user space is ready (e.g. `cd /workspace`). */
  readonly initShellCommands?: readonly string[];
  /** Show raw kernel dmesg boot lines instead of a single compact progress line. @default false */
  readonly verbose?: boolean;
  /** Optional status callback for UI badges/indicators. */
  readonly onStatus?: (status: UnkernelStatus, detail?: string) => void;
  /** Optional kernel boot log listener (receives hidden dmesg lines). */
  readonly onKernelLog?: (line: string) => void;
  /** Fired once the Linux kernel, user space, and host mounts are ready for commands. */
  readonly onReady?: (handle: UnkernelSessionHandle) => void | Promise<void>;
}

import { ansi } from "./ansi.ts";
import type {
  TerminalBackend,
  TerminalIO,
  UnkernelBackendOptions,
  UnkernelDistroPreset,
  UnkernelExecOptions,
  UnkernelExecResult,
  UnkernelFetchRoute,
  UnkernelHostCommand,
  UnkernelMountConfig,
  UnkernelSessionHandle,
  UnkernelSupport,
} from "./types.ts";

/** Release tag matching `unkernel@0.3.0-261130-3ef745b`'s ABI 4 images. */
export const UNKERNEL_RELEASE_TAG = "v0.3.0-261130-3ef745b";

/** CORS-enabled CDN mirror URLs for official `unkernel` read-only `.erofs` distro images. */
export const UNKERNEL_DISTRO_URLS = {
  alpine: `https://mirror.unkernel.dev/github/pithings/unkernel/releases/download/${UNKERNEL_RELEASE_TAG}/alpine.erofs`,
  debian: `https://mirror.unkernel.dev/github/pithings/unkernel/releases/download/${UNKERNEL_RELEASE_TAG}/debian.erofs`,
} as const;

/** Default Wisp networking proxy used by `unkernel.dev` (allows `localhost` and `*.vercel.app`). */
export const UNKERNEL_DEFAULT_WISP_SERVERS = ["wss://wisp.unkernel.dev:6680/"] as const;

/** Default plain-HTTP CORS mirrors for guest package managers (`apt`) and `kw` tool shims (`node`, `bun`, `uv`). */
export const UNKERNEL_DEFAULT_ROUTES: Readonly<Record<string, string>> = {
  "deb.debian.org": "https://mirror.unkernel.dev/deb",
  "mirror.unkernel.dev": "https://mirror.unkernel.dev",
};

interface MemoryFsModeOptions {
  mode?: number;
}

interface MemoryFsRmOptions {
  recursive?: boolean;
  force?: boolean;
}

interface MemoryFsChange {
  type: "create" | "write" | "truncate" | "setattr" | "mkdir" | "symlink" | "remove" | "rename";
  path: string;
  from?: string;
}

interface UnkernelMemoryFs {
  writeFile(path: string, content: string | Uint8Array, opts?: MemoryFsModeOptions): void;
  readText(path: string): string;
  mkdirp(path: string, opts?: MemoryFsModeOptions): void;
  rm(path: string, opts?: MemoryFsRmOptions): void;
  move(from: string, to: string): void;
  onChange(listener: (change: MemoryFsChange) => void): () => void;
}

interface UnkernelConsoleRouter {
  userspace: boolean;
  write(data: Uint8Array | string): void;
  flush(): void;
}

interface UnkernelExitInfo {
  code: number;
  kind: string;
  reason?: string;
}

interface UnkernelStopOptions {
  code?: number;
  reason?: string;
}

interface UnkernelStopResult {
  code: number;
  kind: string;
}

interface UnkernelVm {
  readonly exited: Promise<UnkernelExitInfo>;
  write(input: string | Uint8Array): void;
  onOutput(listener: (bytes: Uint8Array) => void): () => void;
  resize(cols: number, rows: number): void;
  exec(
    file: string,
    args?: readonly string[],
    opts?: UnkernelExecOptions,
  ): Promise<UnkernelExecResult>;
  addCommand(name: string, handler: UnkernelHostCommand): Promise<void>;
  stop(res?: UnkernelStopOptions): Promise<UnkernelStopResult>;
}

interface UnkernelSupportCheck {
  ok: boolean;
  problems: string[];
}

interface UnkernelKernelLineInfo {
  time: number;
  important: boolean;
  raw: string;
}

interface UnkernelConsoleRouterOptions {
  onKernelLine?: (line: string, info: UnkernelKernelLineInfo) => void;
  onUserOutput?: (text: string) => void;
  onUserspace?: (why: string) => void;
  holdMs?: number;
}

interface UnkernelLogOptions {
  log?: (msg: string) => void;
}

interface WebAssemblyJspi {
  Suspending?: unknown;
  promising?: unknown;
}

interface BuiltMountFs {
  fs: UnkernelMemoryFs;
  readOnly: boolean;
}

interface KernelBootProgress {
  stage?: string;
  loaded?: number;
  total?: number;
}

/** Minimal structural type for the dynamically imported `unkernel/web` module. */
export interface UnkernelWebRuntime {
  checkSupport(): Promise<UnkernelSupportCheck>;
  createKernel(options: Record<string, unknown>): Promise<UnkernelVm>;
  MemoryFs: new () => UnkernelMemoryFs;
  ConsoleRouter: new (opts?: UnkernelConsoleRouterOptions) => UnkernelConsoleRouter;
  wispBackend(servers: string | readonly string[], opts?: UnkernelLogOptions): unknown;
  fetchRoutes(
    inner: unknown,
    routes: Record<string, UnkernelFetchRoute>,
    opts?: UnkernelLogOptions,
  ): unknown;
}

export interface UnkernelBackendConfig extends UnkernelBackendOptions {
  /**
   * Explicit lazy loader for `unkernel/web` (e.g. `() => import("unkernel/web")`).
   * Providing this lets app bundlers (Vite/Rollup) emit `unkernel.wasm` and code-split
   * the runtime cleanly while keeping `@barqjs/arc` free of a hard `unkernel` dependency.
   */
  readonly runtime?: () => Promise<unknown>;
}

/** Resolves a distro preset (`"alpine"`, `"debian"`, `"base"`) or URL into a kernel `distro` value. */
export function resolveUnkernelDistro(
  distro: UnkernelDistroPreset | undefined,
): string | undefined {
  if (!distro || distro === "alpine") return UNKERNEL_DISTRO_URLS.alpine;
  if (distro === "debian") return UNKERNEL_DISTRO_URLS.debian;
  if (distro === "base") return undefined;
  return distro;
}

/**
 * Synchronous capability check for `pithings/unkernel` (WebAssembly JSPI
 * `WebAssembly.Suspending`). For a full async round-trip probe, call
 * `unkernel`'s `checkSupport()`.
 */
export function isUnkernelSupported(): UnkernelSupport {
  if (typeof WebAssembly === "undefined") {
    return { supported: false, reason: "WebAssembly is not available in this environment." };
  }
  const wasm = WebAssembly as unknown as WebAssemblyJspi;
  if (typeof wasm.Suspending !== "function" || typeof wasm.promising !== "function") {
    return {
      supported: false,
      reason:
        "Browser lacks WebAssembly JSPI (WebAssembly.Suspending), required by unkernel. Chrome/Edge 137+ or a JSPI-enabled browser is needed.",
    };
  }
  return { supported: true };
}

function buildMountFs(mod: UnkernelWebRuntime, config: UnkernelMountConfig): BuiltMountFs {
  const mem = new mod.MemoryFs();
  for (const [rawPath, entry] of Object.entries(config.files)) {
    const filePath = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
    if (typeof entry === "string" || entry instanceof Uint8Array) {
      mem.writeFile(filePath, entry);
    } else {
      mem.writeFile(
        filePath,
        entry.content,
        entry.mode !== undefined ? { mode: entry.mode } : undefined,
      );
    }
  }
  return { fs: mem, readOnly: config.readOnly ?? false };
}

function normalizeRelPath(guestPath: string): string {
  return guestPath.replace(/^\/+/, "");
}

function normalizeGuestPath(relPath: string): string {
  return relPath.startsWith("/") ? relPath : `/${relPath}`;
}

/**
 * Creates a full Linux-in-WebAssembly `TerminalBackend` powered by `pithings/unkernel`.
 *
 * Supports:
 * - Official Alpine / Debian `.erofs` images (lazy Range-fetched) or zero-download base busybox
 * - Persistent IndexedDB ext4 data disk (`kwdata`) so `node`, `bun`, `apk`/`apt` installs survive reloads
 * - Linux TCP/IP networking via Wisp proxy + host `fetchRoutes()` CORS/local routes
 * - Bidirectional 9p `/workspace` mount synced live with a `ShellFS`
 * - Host JS/Wasm commands (`/run/kw/bin/<name>`) and arbitrary extra 9p mounts
 * - Clean `ConsoleRouter` boot progress line that hands off seamlessly to the Linux login shell
 */
export function createUnkernelBackend(options: UnkernelBackendConfig = {}): TerminalBackend {
  let vm: UnkernelVm | undefined;
  let unsubData: (() => void) | undefined;
  let unsubBinary: (() => void) | undefined;
  let unsubOutput: (() => void) | undefined;
  let unsubWorkspace: (() => void) | undefined;
  let runSeq = 0;

  const distroLabel = options.distro ?? "alpine";
  const distroUrl = resolveUnkernelDistro(distroLabel);

  function cleanupRun(): void {
    unsubData?.();
    unsubData = undefined;
    unsubBinary?.();
    unsubBinary = undefined;
    unsubOutput?.();
    unsubOutput = undefined;
    unsubWorkspace?.();
    unsubWorkspace = undefined;
    const activeVm = vm;
    vm = undefined;
    if (activeVm) {
      void activeVm.stop({ code: 0, reason: "disposed" }).catch(() => {});
    }
  }

  return {
    name: `unkernel:${distroLabel}`,
    async start(io: TerminalIO) {
      cleanupRun();
      const runId = ++runSeq;
      function isStale(): boolean {
        return runId !== runSeq;
      }

      options.onStatus?.("checking");
      const quickCheck = isUnkernelSupported();
      if (!quickCheck.supported) {
        options.onStatus?.("error", quickCheck.reason);
        io.writeln(ansi.red(`[unkernel] ${quickCheck.reason}`));
        return;
      }

      let mod: UnkernelWebRuntime;
      try {
        if (options.runtime) {
          mod = (await options.runtime()) as UnkernelWebRuntime;
        } else {
          const specifier = "unkernel/web";
          mod = (await import(/* @vite-ignore */ specifier)) as UnkernelWebRuntime;
        }
      } catch (err) {
        if (isStale()) return;
        const detail = err instanceof Error ? err.message : String(err);
        const msg = `Could not load \`unkernel/web\` (${detail}). Install \`unkernel\` and pass \`runtime: () => import("unkernel/web")\`.`;
        options.onStatus?.("error", msg);
        io.writeln(ansi.yellow(`[unkernel] ${msg}`));
        return;
      }

      if (isStale()) return;

      const support = await mod.checkSupport();
      if (isStale()) return;
      if (!support.ok) {
        const msg =
          support.problems.join("; ") || "Browser does not satisfy unkernel requirements.";
        options.onStatus?.("error", msg);
        io.writeln(ansi.red(`[unkernel] ${msg}`));
        return;
      }

      options.onStatus?.("booting", distroLabel);
      let bootLineShown = false;
      function writeBootStatus(msg: string): void {
        if (isStale()) return;
        const maxCols = Math.max(40, io.getDimensions().cols - 2);
        const clipped = msg.length > maxCols ? `${msg.slice(0, maxCols - 1)}…` : msg;
        io.write(`\r\x1b[2K${ansi.dim(clipped)}`);
        bootLineShown = true;
      }
      function clearBootStatus(): void {
        if (bootLineShown) {
          io.write("\r\x1b[2K");
          bootLineShown = false;
        }
      }

      writeBootStatus(`[linux] Booting ${distroLabel} (aarch64 Linux in WebAssembly)...`);

      // Build bidirectional workspace MemoryFs (if requested).
      let workspaceMem: UnkernelMemoryFs | undefined;
      const hostMounts: Record<string, unknown> = {};

      if (options.workspace) {
        const { fs: hostFs, mountPath = "/workspace", onGuestChange } = options.workspace;
        workspaceMem = new mod.MemoryFs();
        for (const filePath of hostFs.files()) {
          const content = hostFs.read(filePath);
          if (content !== undefined) {
            workspaceMem.writeFile(normalizeGuestPath(filePath), content);
          }
        }
        unsubWorkspace = workspaceMem.onChange((change) => {
          if (isStale()) return;
          const rel = normalizeRelPath(change.path);
          if (!rel) return;
          if (change.type === "create" || change.type === "write" || change.type === "truncate") {
            try {
              const text = workspaceMem!.readText(change.path);
              hostFs.write(rel, text);
              onGuestChange?.({ type: "write", path: rel, content: text });
            } catch {
              // Ignore transient or unreadable files.
            }
          } else if (change.type === "mkdir") {
            hostFs.mkdir(rel);
            onGuestChange?.({ type: "mkdir", path: rel });
          } else if (change.type === "remove") {
            hostFs.remove(rel);
            onGuestChange?.({ type: "remove", path: rel });
          } else if (change.type === "rename" && change.from) {
            const fromRel = normalizeRelPath(change.from);
            hostFs.move(fromRel, rel);
            onGuestChange?.({ type: "rename", from: fromRel, path: rel });
          }
        });
        hostMounts[mountPath] = workspaceMem;
      }

      if (options.mounts) {
        for (const [mountPath, cfg] of Object.entries(options.mounts)) {
          hostMounts[mountPath] = buildMountFs(mod, cfg);
        }
      }

      // Configure networking (Wisp proxy + plain-HTTP fetchRoutes).
      let netOpt: unknown;
      if (options.net !== false) {
        const netCfg = typeof options.net === "object" ? options.net : {};
        const servers = netCfg.wispServers ?? UNKERNEL_DEFAULT_WISP_SERVERS;
        const routes: Record<string, UnkernelFetchRoute> = {
          ...UNKERNEL_DEFAULT_ROUTES,
          ...netCfg.routes,
        };
        if (options.worker) {
          const stringRoutes: Record<string, string> = {};
          for (const [k, v] of Object.entries(routes)) {
            if (typeof v === "string") stringRoutes[k] = v;
          }
          netOpt = {
            kind: "net",
            backend: { kind: "wisp", servers: [...servers], routes: stringRoutes },
          };
        } else {
          const wisp = mod.wispBackend(servers);
          netOpt = Object.keys(routes).length > 0 ? mod.fetchRoutes(wisp, routes) : wisp;
        }
      }

      // Configure persistent IndexedDB ext4 data disk (`kwdata`) when IndexedDB is available.
      const disks: Record<string, unknown>[] = [];
      const persist = options.persist ?? true;
      if (persist && typeof indexedDB !== "undefined") {
        disks.push({
          kind: "data",
          template: "bundled",
          name: options.dataDiskName ?? "kwdata",
          ...(options.dataDiskSizeBytes ? { size: options.dataDiskSizeBytes } : {}),
        });
      }

      const dims = io.getDimensions();
      const kernelOpts: Record<string, unknown> = {
        ...(distroUrl ? { distro: distroUrl } : {}),
        ...(options.kernel ? { kernel: options.kernel } : {}),
        ...(options.memoryMiB ? { memoryMiB: options.memoryMiB } : {}),
        ...(options.worker ? { worker: true } : {}),
        ...(disks.length > 0 ? { disks } : {}),
        ...(netOpt ? { net: netOpt } : {}),
        ...(Object.keys(hostMounts).length > 0 ? { mounts: hostMounts } : {}),
        ...(options.commands && Object.keys(options.commands).length > 0
          ? { commands: options.commands }
          : {}),
        log(msg: string) {
          options.onKernelLog?.(msg);
        },
        consoleSize: { cols: Math.max(40, dims.cols || 80), rows: Math.max(10, dims.rows || 24) },
        onProgress(p: KernelBootProgress) {
          if (isStale() || !p.stage) return;
          if (p.loaded && p.total) {
            const pct = Math.min(100, Math.round((p.loaded / p.total) * 100));
            writeBootStatus(`[linux] ${p.stage} (${pct}%)...`);
          } else {
            writeBootStatus(`[linux] ${p.stage}...`);
          }
        },
      };

      try {
        const instance = await mod.createKernel(kernelOpts);
        if (isStale()) {
          void instance.stop({ code: 0, reason: "disposed" }).catch(() => {});
          return;
        }
        vm = instance;

        const handle: UnkernelSessionHandle = {
          exec(file, args = [], opts) {
            return instance.exec(file, args, opts);
          },
          syncWorkspaceFile(path, content) {
            workspaceMem?.writeFile(normalizeGuestPath(path), content);
          },
          removeWorkspaceFile(path) {
            workspaceMem?.rm(normalizeGuestPath(path), { recursive: true, force: true });
          },
          addCommand(name, handler) {
            return instance.addCommand(name, handler);
          },
          write(data) {
            instance.write(data);
          },
          async stop() {
            await instance.stop({ code: 0, reason: "stopped" });
          },
        };

        const router = new mod.ConsoleRouter({
          onKernelLine(line, info) {
            options.onKernelLog?.(line);
            if (options.verbose || info.important) {
              clearBootStatus();
              io.writeln(info.important ? ansi.yellow(line) : ansi.dim(line));
            } else if (!router.userspace) {
              writeBootStatus(`[linux] ${line.replace(/^\[\s*[\d.]+\]\s*/, "")}`);
            }
          },
          onUserOutput(text) {
            if (isStale()) return;
            clearBootStatus();
            io.write(text);
          },
          onUserspace() {
            if (isStale()) return;
            clearBootStatus();
            const current = io.getDimensions();
            if (current.cols > 0 && current.rows > 0) {
              instance.resize(current.cols, current.rows);
            }
            void (async () => {
              // Wait for kwtty + all 9p mounts & host commands to settle before running init hooks.
              await instance.exec("/bin/true").catch(() => {});
              if (isStale()) return;
              await Promise.resolve(options.onReady?.(handle)).catch(() => {});
              if (isStale()) return;
              options.onStatus?.("ready", distroLabel);
              if (options.initShellCommands && options.initShellCommands.length > 0) {
                for (const cmd of options.initShellCommands) {
                  instance.write(`${cmd}\n`);
                }
              }
            })();
          },
        });

        unsubOutput = instance.onOutput((bytes) => {
          if (!isStale()) router.write(bytes);
        });

        unsubData = io.onData((data) => {
          if (!isStale()) instance.write(data);
        });

        unsubBinary = io.onBinary?.((data) => {
          if (!isStale()) instance.write(data);
        });

        void instance.exited.then((status) => {
          if (isStale()) return;
          clearBootStatus();
          options.onStatus?.("exited", `${status.kind} (${status.code})`);
          io.writeln(ansi.dim(`\r\n[linux] VM exited (${status.kind}, code ${status.code})`));
        });
      } catch (err) {
        if (isStale()) return;
        clearBootStatus();
        const msg = err instanceof Error ? err.message : String(err);
        options.onStatus?.("error", msg);
        io.writeln(ansi.red(`[unkernel] Boot failed: ${msg}`));
      }
    },
    resize(cols, rows) {
      if (vm && cols > 0 && rows > 0) {
        vm.resize(cols, rows);
      }
    },
    dispose() {
      runSeq++;
      cleanupRun();
    },
  };
}

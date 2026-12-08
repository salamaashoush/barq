import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { virtualFs } from "@barqjs/arc-workbench";
import { virtualFsToShellFS } from "./shell.ts";
import type {
  TerminalDimensions,
  TerminalIO,
  UnkernelExecOptions,
  UnkernelExecResult,
  UnkernelExitInfo,
  UnkernelKernelHandle,
  UnkernelSessionHandle,
  UnkernelSpawnOptions,
  UnkernelWorkspaceChange,
} from "./types.ts";
import { type UnkernelWebRuntime, createUnkernelBackend } from "./unkernel.ts";

interface WebAssemblyMutable {
  Suspending?: unknown;
  promising?: unknown;
}

async function withJspiEnabled(fn: () => Promise<void>): Promise<void> {
  const wasm = WebAssembly as unknown as WebAssemblyMutable;
  const origSuspending = wasm.Suspending;
  const origPromising = wasm.promising;
  if (typeof wasm.Suspending !== "function") {
    wasm.Suspending = function Suspending() {};
  }
  if (typeof wasm.promising !== "function") {
    wasm.promising = function promising() {};
  }
  try {
    await fn();
  } finally {
    if (origSuspending === undefined) delete wasm.Suspending;
    else wasm.Suspending = origSuspending;
    if (origPromising === undefined) delete wasm.promising;
    else wasm.promising = origPromising;
  }
}

interface MockIO {
  readonly io: TerminalIO;
  output(): string;
}

function createMockIO(): MockIO {
  let out = "";
  const dims: TerminalDimensions = { cols: 80, rows: 24 };
  const io: TerminalIO = {
    write(data) {
      out += typeof data === "string" ? data : new TextDecoder().decode(data);
    },
    writeln(line = "") {
      out += `${line}\r\n`;
    },
    clear() {
      out = "";
    },
    onData() {
      return () => {};
    },
    onResize() {
      return () => {};
    },
    getDimensions() {
      return dims;
    },
  };
  return {
    io,
    output() {
      return out;
    },
  };
}

interface ExecCall {
  readonly file: string;
  readonly args: readonly string[];
  readonly opts?: UnkernelExecOptions;
}

interface SpawnCall {
  readonly file?: string;
  readonly args?: readonly string[];
  readonly opts?: UnkernelSpawnOptions;
}

interface MockMemoryFsChange {
  type: "create" | "write" | "truncate" | "setattr" | "mkdir" | "symlink" | "remove" | "rename";
  path: string;
  from?: string;
}

interface MockUnkernelRuntimeState {
  readonly runtime: UnkernelWebRuntime;
  readonly execCalls: ExecCall[];
  readonly spawnCalls: SpawnCall[];
  readonly capturedKernelOpts: () => Record<string, unknown> | undefined;
  readonly vmHandle: () => UnkernelKernelHandle | undefined;
  triggerUserspace(): void;
  emitMemoryFsWrite(path: string, content: string): void;
}

interface MockRuntimeConfig {
  readonly guestRootDir?: string;
  readonly guestMountPrefix?: string;
}

function createMockUnkernelRuntime(config: MockRuntimeConfig = {}): MockUnkernelRuntimeState {
  const execCalls: ExecCall[] = [];
  const spawnCalls: SpawnCall[] = [];
  let capturedOpts: Record<string, unknown> | undefined;
  let activeVm: UnkernelKernelHandle | undefined;
  let onUserspaceCb: ((why: string) => void) | undefined;
  let activeMemChangeListeners: Array<(change: MockMemoryFsChange) => void> = [];
  const memFiles = new Map<string, string | Uint8Array>();

  class FakeMemoryFs {
    writeFile(path: string, content: string | Uint8Array): void {
      memFiles.set(path, content);
    }
    readText(path: string): string {
      const val = memFiles.get(path);
      if (typeof val === "string") return val;
      if (val instanceof Uint8Array) return new TextDecoder().decode(val);
      return "";
    }
    mkdirp(): void {}
    rm(path: string): void {
      memFiles.delete(path);
    }
    move(from: string, to: string): void {
      const val = memFiles.get(from);
      if (val !== undefined) {
        memFiles.delete(from);
        memFiles.set(to, val);
      }
    }
    onChange(listener: (change: MockMemoryFsChange) => void): () => void {
      activeMemChangeListeners.push(listener);
      return () => {
        activeMemChangeListeners = activeMemChangeListeners.filter((fn) => fn !== listener);
      };
    }
  }

  interface MockConsoleRouterOptions {
    onUserspace?: (why: string) => void;
  }

  class FakeConsoleRouter {
    userspace = false;
    constructor(opts?: MockConsoleRouterOptions) {
      onUserspaceCb = opts?.onUserspace;
    }
    write(): void {}
    flush(): void {}
  }

  const runtime: UnkernelWebRuntime = {
    async checkSupport() {
      return { ok: true, problems: [] };
    },
    async createKernel(kernelOpts) {
      capturedOpts = kernelOpts;
      const exited = new Promise<UnkernelExitInfo>(() => {});
      const vm: UnkernelKernelHandle = {
        exited,
        write() {},
        onOutput() {
          return () => {};
        },
        resize() {},
        async exec(file, args = [], opts): Promise<UnkernelExecResult> {
          execCalls.push({ file, args, opts });
          if (config.guestRootDir && file === "/bin/sh" && typeof opts?.input === "string") {
            const mountPrefix = config.guestMountPrefix ?? "/workspace";
            const rewritten = opts.input.split(mountPrefix).join(config.guestRootDir);
            const proc = Bun.spawnSync(["/bin/sh", ...args], {
              stdin: new TextEncoder().encode(rewritten),
              stdout: "pipe",
              stderr: "pipe",
            });
            return {
              stdout: new TextDecoder().decode(proc.stdout),
              stderr: new TextDecoder().decode(proc.stderr),
              exitCode: proc.exitCode,
              signal: null,
            };
          }
          return { stdout: "", stderr: "", exitCode: 0, signal: null };
        },
        async spawn(file, args, opts) {
          spawnCalls.push({ file, args, opts });
          return { pid: 42, file, args, opts };
        },
        async addCommand() {},
        async stop() {
          return { code: 0, kind: "stopped" };
        },
      };
      activeVm = vm;
      return vm;
    },
    MemoryFs: FakeMemoryFs,
    ConsoleRouter: FakeConsoleRouter,
    wispBackend() {
      return { kind: "mock-wisp" };
    },
    fetchRoutes(inner) {
      return inner;
    },
  };

  return {
    runtime,
    execCalls,
    spawnCalls,
    capturedKernelOpts() {
      return capturedOpts;
    },
    vmHandle() {
      return activeVm;
    },
    triggerUserspace() {
      onUserspaceCb?.("ready");
    },
    emitMemoryFsWrite(path, content) {
      memFiles.set(path, content);
      for (const listener of activeMemChangeListeners) {
        listener({ type: "write", path });
      }
    },
  };
}

describe("terminal/unkernel atomic sync, disks, and shared kernel handle", () => {
  test("atomic syncMode bypasses 9p mount, executes binary-safe base64+mv staging, and tracks deltas", async () => {
    const tempGuestRoot = mkdtempSync(join(tmpdir(), "arc-terminal-unkernel-"));
    try {
      await withJspiEnabled(async () => {
        const vfs = virtualFs({
          "main.compact": "pragma language_version 0.16;\nexport ledger count: Counter;\n",
          src: {
            "helper's file.txt": "quoted & spaced\n",
            "empty.txt": "",
          },
        });
        const mockRuntime = createMockUnkernelRuntime({
          guestRootDir: tempGuestRoot,
          guestMountPrefix: "/workspace",
        });
        const mockIo = createMockIO();

        let resolveReady: ((handle: UnkernelSessionHandle) => void) | undefined;
        const readyPromise = new Promise<UnkernelSessionHandle>((resolve) => {
          resolveReady = resolve;
        });

        const backend = createUnkernelBackend({
          distro: "alpine",
          net: false,
          persist: false,
          workspace: {
            fs: virtualFsToShellFS(vfs),
            mountPath: "/workspace",
            syncMode: "atomic",
          },
          runtime: async () => mockRuntime.runtime,
          onReady(handle) {
            resolveReady?.(handle);
          },
        });

        await backend.start(mockIo.io);

        // In `"atomic"` mode, no 9p MemoryFs mount should be created for `/workspace`
        const kernelOpts = mockRuntime.capturedKernelOpts();
        expect(kernelOpts?.mounts).toBeUndefined();

        mockRuntime.triggerUserspace();
        const handle = await readyPromise;

        // Initial workspace snapshot was flushed atomically before onReady fired
        expect(readFileSync(join(tempGuestRoot, "main.compact"), "utf8")).toBe(
          "pragma language_version 0.16;\nexport ledger count: Counter;\n",
        );
        expect(readFileSync(join(tempGuestRoot, "src/helper's file.txt"), "utf8")).toBe(
          "quoted & spaced\n",
        );
        expect(readFileSync(join(tempGuestRoot, "src/empty.txt")).byteLength).toBe(0);

        const initialExecCount = mockRuntime.execCalls.length;
        const firstSyncCall = mockRuntime.execCalls.find((c) => c.file === "/bin/sh");
        expect(firstSyncCall?.args).toEqual(["-e"]);
        expect(typeof firstSyncCall?.opts?.input).toBe("string");
        expect(firstSyncCall?.opts?.input as string).toContain("mkdir -p");
        expect(firstSyncCall?.opts?.input as string).toContain("base64 -d");
        expect(firstSyncCall?.opts?.input as string).toContain("mv -f");

        // Second snapshot sync with no changes is a zero-exec no-op
        await handle.syncFiles();
        expect(mockRuntime.execCalls.length).toBe(initialExecCount);

        // Mutate one file and delete another in host VFS -> delta sync only touches those
        vfs.write("main.compact", "export ledger v2: Counter;\n");
        vfs.remove("src/empty.txt");
        await handle.syncFiles();
        expect(mockRuntime.execCalls.length).toBe(initialExecCount + 1);
        expect(readFileSync(join(tempGuestRoot, "main.compact"), "utf8")).toBe(
          "export ledger v2: Counter;\n",
        );
        expect(existsSync(join(tempGuestRoot, "src/empty.txt"))).toBe(false);

        const deltaScript = mockRuntime.execCalls.at(-1)?.opts?.input as string;
        expect(deltaScript).toContain("main.compact");
        expect(deltaScript).not.toContain("helper's file.txt");
        expect(deltaScript).toContain("rm -rf --");

        // Explicit binary-safe syncFiles with arbitrary raw bytes (NUL, 0xff, invalid UTF-8)
        const rawBinary = new Uint8Array([0x00, 0x01, 0x7f, 0x80, 0xfe, 0xff, 0x0a, 0x0d, 0x00]);
        await handle.syncFiles(
          new Map<string, string | Uint8Array>([
            ["artifacts/circuit.zkir", rawBinary],
            ["artifacts/meta.json", '{"ok":true}\n'],
          ]),
        );
        const writtenBinary = new Uint8Array(
          readFileSync(join(tempGuestRoot, "artifacts/circuit.zkir")),
        );
        expect(writtenBinary).toEqual(rawBinary);
        expect(readFileSync(join(tempGuestRoot, "artifacts/meta.json"), "utf8")).toBe(
          '{"ok":true}\n',
        );

        // Path traversal is rejected cleanly
        await expect(handle.syncFiles(new Map([["../etc/passwd", "nope"]]))).rejects.toThrow(
          "Workspace file path must stay within mount root",
        );

        backend.dispose?.();
      });
    } finally {
      rmSync(tempGuestRoot, { recursive: true, force: true });
    }
  });

  test("forwards custom extra disks and exposes shared kernel handle and spawn()", async () => {
    await withJspiEnabled(async () => {
      const mockRuntime = createMockUnkernelRuntime();
      const mockIo = createMockIO();

      let resolveReady: ((handle: UnkernelSessionHandle) => void) | undefined;
      const readyPromise = new Promise<UnkernelSessionHandle>((resolve) => {
        resolveReady = resolve;
      });

      const toolchainDisk = {
        kind: "http" as const,
        url: "https://cdn.example/toolchain-compact.img",
        readOnly: true,
      };

      const backend = createUnkernelBackend({
        distro: "alpine",
        net: false,
        persist: false,
        disks: [toolchainDisk],
        runtime: async () => mockRuntime.runtime,
        onReady(handle) {
          resolveReady?.(handle);
        },
      });

      await backend.start(mockIo.io);
      const kernelOpts = mockRuntime.capturedKernelOpts();
      expect(kernelOpts?.disks).toEqual([toolchainDisk]);

      mockRuntime.triggerUserspace();
      const handle = await readyPromise;

      expect(handle.kernel).toBe(mockRuntime.vmHandle()!);
      const proc = await handle.spawn("compactc", ["--version"], {
        cwd: "/workspace",
        pty: false,
      });
      expect(proc).toEqual({
        pid: 42,
        file: "compactc",
        args: ["--version"],
        opts: { cwd: "/workspace", pty: false },
      });
      expect(mockRuntime.spawnCalls).toHaveLength(1);

      backend.dispose?.();
    });
  });

  test("mount syncMode keeps 9p mount active while supporting explicit atomic syncFiles", async () => {
    await withJspiEnabled(async () => {
      const vfs = virtualFs({ "a.txt": "hello" });
      const guestChanges: UnkernelWorkspaceChange[] = [];
      const mockRuntime = createMockUnkernelRuntime();
      const mockIo = createMockIO();

      let resolveReady: ((handle: UnkernelSessionHandle) => void) | undefined;
      const readyPromise = new Promise<UnkernelSessionHandle>((resolve) => {
        resolveReady = resolve;
      });

      const backend = createUnkernelBackend({
        distro: "alpine",
        net: false,
        persist: false,
        workspace: {
          fs: virtualFsToShellFS(vfs),
          mountPath: "/workspace",
          syncMode: "mount",
          onGuestChange(change) {
            guestChanges.push(change);
          },
        },
        runtime: async () => mockRuntime.runtime,
        onReady(handle) {
          resolveReady?.(handle);
        },
      });

      await backend.start(mockIo.io);
      const kernelOpts = mockRuntime.capturedKernelOpts();
      const mounts = kernelOpts?.mounts as Record<string, unknown> | undefined;
      expect(mounts?.["/workspace"]).toBeDefined();

      mockRuntime.triggerUserspace();
      const handle = await readyPromise;

      // Guest write propagates back to host VFS
      mockRuntime.emitMemoryFsWrite("/b.txt", "from-guest");
      expect(vfs.read("b.txt")).toBe("from-guest");
      expect(guestChanges).toEqual([{ type: "write", path: "b.txt", content: "from-guest" }]);

      // Explicit atomic flush still works on top of mount mode
      await handle.syncFiles(new Map([["a.txt", "updated-atomically"]]));
      const syncCall = mockRuntime.execCalls.find((c) => c.file === "/bin/sh");
      expect(syncCall?.args).toEqual(["-e"]);
      expect(syncCall?.opts?.input as string).toContain("mv -f");

      backend.dispose?.();
    });
  });
});

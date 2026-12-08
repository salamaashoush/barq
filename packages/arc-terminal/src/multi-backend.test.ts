import { describe, expect, test } from "bun:test";

import { stripAnsi } from "./ansi.ts";
import { type ExecutionTier, createSwitchableBackend } from "./multi-backend.ts";
import type { TerminalBackend, TerminalDimensions, TerminalIO } from "./types.ts";

interface MockTerminalHarness {
  readonly io: TerminalIO;
  readonly clearedCount: () => number;
  send(data: string): void;
  sendBinary(data: Uint8Array): void;
  resize(cols: number, rows: number): void;
  text(): string;
  raw(): string;
  listenerCount(): number;
}

function createMockIO(initialCols = 80, initialRows = 24): MockTerminalHarness {
  let dims: TerminalDimensions = { cols: initialCols, rows: initialRows };
  let output = "";
  let clears = 0;
  const dataListeners = new Set<(data: string) => void>();
  const binaryListeners = new Set<(data: Uint8Array) => void>();
  const resizeListeners = new Set<(next: TerminalDimensions) => void>();

  const io: TerminalIO = {
    write(data) {
      output += typeof data === "string" ? data : new TextDecoder().decode(data);
    },
    writeln(line = "") {
      output += `${line}\r\n`;
    },
    clear() {
      clears++;
      output = "";
    },
    onData(listener) {
      dataListeners.add(listener);
      return () => dataListeners.delete(listener);
    },
    onBinary(listener) {
      binaryListeners.add(listener);
      return () => binaryListeners.delete(listener);
    },
    onResize(listener) {
      resizeListeners.add(listener);
      return () => resizeListeners.delete(listener);
    },
    getDimensions() {
      return dims;
    },
  };

  return {
    io,
    clearedCount() {
      return clears;
    },
    send(data) {
      for (const fn of dataListeners) fn(data);
    },
    sendBinary(data) {
      for (const fn of binaryListeners) fn(data);
    },
    resize(cols, rows) {
      dims = { cols, rows };
      for (const fn of resizeListeners) fn(dims);
    },
    text() {
      return stripAnsi(output);
    },
    raw() {
      return output;
    },
    listenerCount() {
      return dataListeners.size + binaryListeners.size + resizeListeners.size;
    },
  };
}

interface FakeBackendSpy {
  readonly backend: TerminalBackend;
  readonly receivedData: string[];
  readonly receivedBinary: Uint8Array[];
  readonly receivedResizes: TerminalDimensions[];
  readonly ioRef: () => TerminalIO | undefined;
  readonly startCount: () => number;
  readonly disposeCount: () => number;
}

function createFakeBackend(name: string, leaky = false): FakeBackendSpy {
  const receivedData: string[] = [];
  const receivedBinary: Uint8Array[] = [];
  const receivedResizes: TerminalDimensions[] = [];
  let starts = 0;
  let disposes = 0;
  let capturedIo: TerminalIO | undefined;
  let unsubData: (() => void) | undefined;
  let unsubBinary: (() => void) | undefined;

  const backend: TerminalBackend = {
    name,
    start(io) {
      starts++;
      capturedIo = io;
      io.writeln(`started:${name}`);
      unsubData = io.onData((data) => {
        receivedData.push(data);
        io.write(`${name}:${data}`);
      });
      unsubBinary = io.onBinary?.((data) => {
        receivedBinary.push(data);
      });
    },
    resize(cols, rows) {
      receivedResizes.push({ cols, rows });
    },
    dispose() {
      disposes++;
      if (!leaky) {
        unsubData?.();
        unsubBinary?.();
      }
    },
  };

  return {
    backend,
    receivedData,
    receivedBinary,
    receivedResizes,
    ioRef() {
      return capturedIo;
    },
    startCount() {
      return starts;
    },
    disposeCount() {
      return disposes;
    },
  };
}

interface TierTransition {
  readonly next: ExecutionTier;
  readonly prev: ExecutionTier | null;
}

describe("terminal/multi-backend", () => {
  test("validates configuration and exposes tiers in canonical order", () => {
    expect(() => createSwitchableBackend({ backends: {} })).toThrow();
    expect(() =>
      createSwitchableBackend({
        backends: { remote: createFakeBackend("ws").backend },
        initialTier: "virtual",
      }),
    ).toThrow();

    const switchable = createSwitchableBackend({
      backends: {
        remote: createFakeBackend("ws").backend,
        virtual: createFakeBackend("vsh").backend,
        unkernel: createFakeBackend("linux").backend,
      },
    });

    expect(switchable.availableTiers()).toEqual(["virtual", "unkernel", "remote"]);
    expect(switchable.tier()).toBe("virtual");
  });

  test("switches live across tiers, disposes previous backend, isolates leaky IO, and forwards resize", async () => {
    const virtualSpy = createFakeBackend("virtual-shell", true);
    const unkernelSpy = createFakeBackend("unkernel:alpine");
    const remoteSpy = createFakeBackend("ws-pty");
    const transitions: TierTransition[] = [];
    const mock = createMockIO(100, 30);

    const switchable = createSwitchableBackend({
      backends: {
        virtual: virtualSpy.backend,
        unkernel: unkernelSpy.backend,
        remote: remoteSpy.backend,
      },
      onTierChange(next, prev) {
        transitions.push({ next, prev });
      },
    });

    await switchable.start(mock.io);
    expect(switchable.tier()).toBe("virtual");
    expect(virtualSpy.startCount()).toBe(1);
    expect(mock.clearedCount()).toBe(0);
    expect(mock.text()).toContain("started:virtual-shell");

    mock.send("hi");
    mock.sendBinary(new Uint8Array([1, 2]));
    switchable.resize?.(110, 32);
    expect(virtualSpy.receivedData).toEqual(["hi"]);
    expect(virtualSpy.receivedBinary).toEqual([new Uint8Array([1, 2])]);
    expect(virtualSpy.receivedResizes).toEqual([{ cols: 110, rows: 32 }]);

    // Switch live from Tier 0 (virtual, intentionally leaky) to Tier 1 (unkernel)
    await switchable.setTier("unkernel");
    expect(switchable.tier()).toBe("unkernel");
    expect(virtualSpy.disposeCount()).toBe(1);
    expect(unkernelSpy.startCount()).toBe(1);
    expect(mock.clearedCount()).toBe(1);
    expect(mock.text()).toContain("Tier 1 · Unkernel Linux VM");
    expect(mock.text()).toContain("(unkernel:alpine)");
    expect(mock.text()).toContain("started:unkernel:alpine");

    // Stale writes from the disposed leaky backend must be blocked by scoped IO
    virtualSpy.ioRef()?.write("STALE_OUTPUT");
    expect(mock.text()).not.toContain("STALE_OUTPUT");

    // Input & resize now route ONLY to Tier 1 (not leaked to Tier 0)
    mock.send("uname");
    switchable.resize?.(120, 40);
    expect(virtualSpy.receivedData).toEqual(["hi"]);
    expect(unkernelSpy.receivedData).toEqual(["uname"]);
    expect(unkernelSpy.receivedResizes).toEqual([{ cols: 120, rows: 40 }]);

    // Switch live to Tier 2 (remote)
    await switchable.setTier("remote");
    expect(switchable.tier()).toBe("remote");
    expect(unkernelSpy.disposeCount()).toBe(1);
    expect(remoteSpy.startCount()).toBe(1);
    expect(mock.clearedCount()).toBe(2);
    expect(mock.text()).toContain("Tier 2 · Remote PTY");

    mock.send("pact");
    switchable.resize?.(140, 50);
    expect(remoteSpy.receivedData).toEqual(["pact"]);
    expect(remoteSpy.receivedResizes).toEqual([{ cols: 140, rows: 50 }]);

    // Switching to already-active tier is a no-op
    await switchable.setTier("remote");
    expect(remoteSpy.startCount()).toBe(1);
    expect(remoteSpy.disposeCount()).toBe(0);

    // Clean dispose tears down active tier and unsubscribes all root IO listeners
    switchable.dispose?.();
    expect(remoteSpy.disposeCount()).toBe(1);
    expect(mock.listenerCount()).toBe(0);

    // Late writes after dispose are ignored
    remoteSpy.ioRef()?.write("AFTER_DISPOSE");
    expect(mock.text()).not.toContain("AFTER_DISPOSE");

    expect(transitions).toEqual([
      { next: "virtual", prev: null },
      { next: "unkernel", prev: "virtual" },
      { next: "remote", prev: "unkernel" },
    ]);
  });

  test("supports lazy backend factories, pre-start setTier, and custom switch banners", async () => {
    let factoryCalls = 0;
    const mock = createMockIO();

    const switchable = createSwitchableBackend({
      backends: {
        virtual: () => createFakeBackend(`vsh-${++factoryCalls}`).backend,
        remote: () => createFakeBackend(`pty-${++factoryCalls}`).backend,
      },
      clearOnSwitch: false,
      formatBanner(tier, backend) {
        return `>>> SWITCHED TO ${tier}:${backend.name}`;
      },
    });

    // Switch before start sets initial activation tier without instantiating yet
    await switchable.setTier("remote");
    expect(factoryCalls).toBe(0);
    expect(switchable.tier()).toBe("remote");

    await switchable.start(mock.io);
    expect(factoryCalls).toBe(1);
    expect(mock.text()).toContain("started:pty-1");

    await switchable.setTier("virtual");
    expect(factoryCalls).toBe(2);
    expect(mock.clearedCount()).toBe(0);
    expect(mock.text()).toContain(">>> SWITCHED TO virtual:vsh-2");
    expect(mock.text()).toContain("started:vsh-2");

    await expect(switchable.setTier("unkernel")).rejects.toThrow();

    switchable.dispose?.();
    await expect(switchable.setTier("remote")).rejects.toThrow();
  });
});

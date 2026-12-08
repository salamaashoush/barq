import { describe, expect, test } from "bun:test";

import { stripAnsi } from "./ansi.ts";
import { bytesToBase64 } from "./base64.ts";
import type { TerminalDimensions, TerminalIO } from "./types.ts";
import {
  type WebSocketCloseEventLike,
  type WebSocketErrorEventLike,
  type WebSocketEventMap,
  type WebSocketEventType,
  type WebSocketLike,
  type WebSocketMessageEventLike,
  type WebSocketPtyStatus,
  createWebSocketPtyBackend,
} from "./ws-pty.ts";

interface MockTerminalHarness {
  readonly io: TerminalIO;
  readonly chunks: Array<string | Uint8Array>;
  send(data: string): void;
  sendBinary(data: Uint8Array): void;
  resize(cols: number, rows: number): void;
  text(): string;
  listenerCount(): number;
}

function createMockIO(initialCols = 80, initialRows = 24): MockTerminalHarness {
  let dims: TerminalDimensions = { cols: initialCols, rows: initialRows };
  const chunks: Array<string | Uint8Array> = [];
  const dataListeners = new Set<(data: string) => void>();
  const binaryListeners = new Set<(data: Uint8Array) => void>();
  const resizeListeners = new Set<(next: TerminalDimensions) => void>();

  const io: TerminalIO = {
    write(data) {
      chunks.push(data);
    },
    writeln(line = "") {
      chunks.push(`${line}\r\n`);
    },
    clear() {
      chunks.length = 0;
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
    chunks,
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
      const decoder = new TextDecoder();
      return stripAnsi(chunks.map((c) => (typeof c === "string" ? c : decoder.decode(c))).join(""));
    },
    listenerCount() {
      return dataListeners.size + binaryListeners.size + resizeListeners.size;
    },
  };
}

interface CloseRecord {
  readonly code?: number;
  readonly reason?: string;
}

interface MockWebSocket extends WebSocketLike {
  readonly url: string;
  readonly protocols: string | string[] | undefined;
  readonly sent: Array<string | Uint8Array | ArrayBuffer>;
  readonly closeCalls: CloseRecord[];
  emitOpen(): void;
  emitMessage(data: unknown): void;
  emitError(message?: string): void;
  emitClose(code?: number, reason?: string): void;
}

interface MockWebSocketListeners {
  open: Set<(ev: unknown) => void>;
  message: Set<(ev: WebSocketMessageEventLike) => void>;
  error: Set<(ev: WebSocketErrorEventLike) => void>;
  close: Set<(ev: WebSocketCloseEventLike) => void>;
}

function createMockWebSocket(url: string, protocols?: string | string[]): MockWebSocket {
  let state = 0;
  const sent: Array<string | Uint8Array | ArrayBuffer> = [];
  const closeCalls: CloseRecord[] = [];
  const listeners: MockWebSocketListeners = {
    open: new Set(),
    message: new Set(),
    error: new Set(),
    close: new Set(),
  };

  const ws: MockWebSocket = {
    url,
    protocols,
    sent,
    closeCalls,
    binaryType: "blob",
    get readyState() {
      return state;
    },
    addEventListener<K extends WebSocketEventType>(
      type: K,
      listener: (ev: WebSocketEventMap[K]) => void,
    ) {
      (listeners[type] as Set<(ev: WebSocketEventMap[K]) => void>).add(listener);
    },
    removeEventListener<K extends WebSocketEventType>(
      type: K,
      listener: (ev: WebSocketEventMap[K]) => void,
    ) {
      (listeners[type] as Set<(ev: WebSocketEventMap[K]) => void>).delete(listener);
    },
    send(data) {
      sent.push(data);
    },
    close(code, reason) {
      closeCalls.push({ code, reason });
      if (state !== 3) {
        state = 3;
      }
    },
    emitOpen() {
      state = 1;
      for (const fn of listeners.open) fn({});
    },
    emitMessage(data) {
      const ev: WebSocketMessageEventLike = { data };
      for (const fn of listeners.message) fn(ev);
    },
    emitError(message) {
      const ev: WebSocketErrorEventLike = { message };
      for (const fn of listeners.error) fn(ev);
    },
    emitClose(code = 1006, reason = "") {
      state = 3;
      const ev: WebSocketCloseEventLike = { code, reason, wasClean: code === 1000 };
      for (const fn of listeners.close) fn(ev);
    },
  };

  return ws;
}

interface StatusRecord {
  readonly status: WebSocketPtyStatus;
  readonly detail?: string;
}

interface ExitRecord {
  readonly code: number;
  readonly signal?: string;
  readonly reason?: string;
}

async function waitMs(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

describe("terminal/ws-pty", () => {
  test("raw framing forwards UTF-8 and binary frames, auth token, protocols, and custom resize", () => {
    const sockets: MockWebSocket[] = [];
    const statuses: StatusRecord[] = [];
    const mock = createMockIO(100, 30);

    const backend = createWebSocketPtyBackend({
      url: "ws://127.0.0.1:8787/pty",
      token: "secret-42",
      protocols: ["pact-pty.v1"],
      framing: "raw",
      reconnect: false,
      encodeResize(cols, rows) {
        return `R:${cols}x${rows}`;
      },
      onStatusChange(status, detail) {
        statuses.push({ status, detail });
      },
      webSocket(url, protocols) {
        const ws = createMockWebSocket(url, protocols);
        sockets.push(ws);
        return ws;
      },
    });

    void backend.start(mock.io);
    expect(sockets).toHaveLength(1);
    const ws = sockets[0]!;
    expect(ws.url).toBe("ws://127.0.0.1:8787/pty?token=secret-42");
    expect(ws.protocols).toEqual(["pact-pty.v1"]);
    expect(ws.binaryType).toBe("arraybuffer");
    expect(backend.status()).toBe("connecting");

    // Input before open is safely ignored
    mock.send("ignored");
    expect(ws.sent).toHaveLength(0);

    ws.emitOpen();
    expect(backend.status()).toBe("connected");
    // Initial resize sent on open
    expect(ws.sent).toEqual(["R:100x30"]);

    // Outbound text & binary input
    mock.send("ls -la\r");
    const rawBin = new Uint8Array([0x1b, 0x5b, 0x4d, 0x20, 0xff]);
    mock.sendBinary(rawBin);
    expect(ws.sent[1]).toBe("ls -la\r");
    expect(ws.sent[2]).toEqual(rawBin);

    // Inbound UTF-8 text, Uint8Array, and ArrayBuffer
    ws.emitMessage("hello ");
    ws.emitMessage(new Uint8Array([0x77, 0x6f, 0x72, 0x6c, 0x64]));
    const ab = new Uint8Array([0x21]).buffer;
    ws.emitMessage(ab);
    expect(mock.text()).toBe("hello world!");

    // Resize deduplicates identical dimensions
    backend.resize?.(100, 30);
    expect(ws.sent).toHaveLength(3);
    backend.resize?.(120, 40);
    expect(ws.sent[3]).toBe("R:120x40");

    backend.dispose?.();
    expect(backend.status()).toBe("disconnected");
    expect(ws.closeCalls[0]).toEqual({ code: 1000, reason: "disposed" });
    expect(mock.listenerCount()).toBe(0);
    expect(statuses.map((s) => s.status)).toEqual(["connecting", "connected", "disconnected"]);
  });

  test("json framing encodes input/binary/resize and decodes utf8/base64 output and exit", () => {
    const sockets: MockWebSocket[] = [];
    const exits: ExitRecord[] = [];
    const mock = createMockIO(90, 25);

    const backend = createWebSocketPtyBackend({
      url: "wss://sandbox.example/pty?session=abc",
      token: "tok-99",
      framing: "json",
      reconnect: { maxRetries: 3, initialDelayMs: 5 },
      onExit(code, signal, reason) {
        exits.push({ code, signal, reason });
      },
      webSocket(url, protocols) {
        const ws = createMockWebSocket(url, protocols);
        sockets.push(ws);
        return ws;
      },
    });

    void backend.start(mock.io);
    const ws = sockets[0]!;
    expect(ws.url).toBe("wss://sandbox.example/pty?session=abc&token=tok-99");

    ws.emitOpen();
    expect(JSON.parse(ws.sent[0] as string)).toEqual({ type: "resize", cols: 90, rows: 25 });

    mock.send("uname -a\n");
    expect(JSON.parse(ws.sent[1] as string)).toEqual({ type: "input", data: "uname -a\n" });

    const binBytes = new Uint8Array([0x00, 0x01, 0xfe, 0xff]);
    mock.sendBinary(binBytes);
    expect(JSON.parse(ws.sent[2] as string)).toEqual({
      type: "input",
      data: bytesToBase64(binBytes),
      encoding: "base64",
    });

    backend.resize?.(132, 43);
    expect(JSON.parse(ws.sent[3] as string)).toEqual({ type: "resize", cols: 132, rows: 43 });

    // Inbound utf8 and base64 output
    ws.emitMessage(JSON.stringify({ type: "output", data: "Linux " }));
    ws.emitMessage(
      JSON.stringify({
        type: "output",
        data: bytesToBase64(new Uint8Array([0x4f, 0x4b])),
        encoding: "base64",
      }),
    );
    // Malformed JSON is ignored safely
    ws.emitMessage("{not-json");
    expect(mock.text()).toBe("Linux OK");

    // Exit frame notifies host and prevents reconnect loop on close
    ws.emitMessage(JSON.stringify({ type: "exit", code: 0, signal: "SIGTERM", reason: "done" }));
    expect(exits).toEqual([{ code: 0, signal: "SIGTERM", reason: "done" }]);
    expect(mock.text()).toContain("Process exited (code 0, signal SIGTERM)");

    ws.emitClose(1000, "normal");
    expect(backend.status()).toBe("disconnected");
    expect(sockets).toHaveLength(1);

    backend.dispose?.();
  });

  test("reconnects with exponential backoff up to maxRetries and stops cleanly on dispose", async () => {
    const sockets: MockWebSocket[] = [];
    const statuses: StatusRecord[] = [];
    const mock = createMockIO(80, 24);

    const backend = createWebSocketPtyBackend({
      url: "ws://localhost:9000/pty",
      framing: "json",
      reconnect: { maxRetries: 2, initialDelayMs: 10, maxDelayMs: 50, factor: 2 },
      onStatusChange(status, detail) {
        statuses.push({ status, detail });
      },
      webSocket(url, protocols) {
        const ws = createMockWebSocket(url, protocols);
        sockets.push(ws);
        return ws;
      },
    });

    void backend.start(mock.io);
    sockets[0]!.emitOpen();
    expect(backend.status()).toBe("connected");

    // Drop #1 -> schedules retry 1/2 (10ms)
    sockets[0]!.emitError("socket reset");
    sockets[0]!.emitClose(1006, "abnormal");
    expect(backend.status()).toBe("reconnecting");
    expect(statuses.at(-1)?.detail).toBe("attempt 1/2 in 10ms");

    await waitMs(25);
    expect(sockets).toHaveLength(2);

    // Drop #2 without opening -> schedules retry 2/2 (20ms)
    sockets[1]!.emitClose(1006, "still down");
    expect(backend.status()).toBe("reconnecting");
    expect(statuses.at(-1)?.detail).toBe("attempt 2/2 in 20ms");

    await waitMs(35);
    expect(sockets).toHaveLength(3);

    // Reconnect succeeds -> retry counter resets and resize is re-sent
    sockets[2]!.emitOpen();
    expect(backend.status()).toBe("connected");
    expect(JSON.parse(sockets[2]!.sent[0] as string)).toEqual({
      type: "resize",
      cols: 80,
      rows: 24,
    });

    // Drop again -> starts back at attempt 1/2, then dispose cancels the timer
    sockets[2]!.emitClose(1006, "drop");
    expect(backend.status()).toBe("reconnecting");
    expect(statuses.at(-1)?.detail).toBe("attempt 1/2 in 10ms");

    backend.dispose?.();
    expect(backend.status()).toBe("disconnected");
    await waitMs(30);
    expect(sockets).toHaveLength(3);
  });

  test("gives up after exhausting maxRetries and marks status disconnected", async () => {
    const sockets: MockWebSocket[] = [];
    const mock = createMockIO(80, 24);

    const backend = createWebSocketPtyBackend({
      url: "ws://localhost:9001/pty",
      reconnect: { maxRetries: 1, initialDelayMs: 5 },
      webSocket(url, protocols) {
        const ws = createMockWebSocket(url, protocols);
        sockets.push(ws);
        return ws;
      },
    });

    void backend.start(mock.io);
    sockets[0]!.emitClose(1006, "refused");
    expect(backend.status()).toBe("reconnecting");

    await waitMs(20);
    expect(sockets).toHaveLength(2);
    sockets[1]!.emitClose(1006, "still refused");
    expect(backend.status()).toBe("disconnected");
    expect(mock.text()).toContain("Disconnected");

    backend.dispose?.();
  });
});

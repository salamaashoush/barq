import { ansi } from "./ansi.ts";
import { base64ToBytes, bytesToBase64 } from "./base64.ts";
import type { TerminalBackend, TerminalIO } from "./types.ts";

/** Connection lifecycle state emitted by `createWebSocketPtyBackend`. */
export type WebSocketPtyStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "error";

/** Wire framing protocol spoken over the PTY WebSocket. */
export type WebSocketPtyFraming = "raw" | "json";

export interface WebSocketPtyReconnectOptions {
  /** Enable automatic exponential-backoff reconnection on unexpected disconnect. @default true */
  readonly enabled?: boolean;
  /** Maximum consecutive reconnection attempts before giving up. @default 5 */
  readonly maxRetries?: number;
  /** Initial reconnect delay in milliseconds. @default 500 */
  readonly initialDelayMs?: number;
  /** Maximum reconnect delay cap in milliseconds. @default 15000 */
  readonly maxDelayMs?: number;
  /** Exponential backoff multiplier per retry. @default 2 */
  readonly factor?: number;
}

export interface WebSocketPtyInputMessage {
  readonly type: "input";
  readonly data: string;
  readonly encoding?: "utf8" | "base64";
}

export interface WebSocketPtyOutputMessage {
  readonly type: "output";
  readonly data: string;
  readonly encoding?: "utf8" | "base64";
}

export interface WebSocketPtyResizeMessage {
  readonly type: "resize";
  readonly cols: number;
  readonly rows: number;
}

export interface WebSocketPtyExitMessage {
  readonly type: "exit";
  readonly code?: number;
  readonly signal?: string;
  readonly reason?: string;
}

export type WebSocketPtyMessage =
  | WebSocketPtyInputMessage
  | WebSocketPtyOutputMessage
  | WebSocketPtyResizeMessage
  | WebSocketPtyExitMessage;

export interface WebSocketMessageEventLike {
  readonly data: unknown;
}

export interface WebSocketCloseEventLike {
  readonly code?: number;
  readonly reason?: string;
  readonly wasClean?: boolean;
}

export interface WebSocketErrorEventLike {
  readonly message?: string;
  readonly error?: unknown;
}

export type WebSocketEventMap = {
  open: unknown;
  message: WebSocketMessageEventLike;
  error: WebSocketErrorEventLike;
  close: WebSocketCloseEventLike;
};

export type WebSocketEventType = keyof WebSocketEventMap;

/** Structural subset of browser/Bun `WebSocket` needed by `createWebSocketPtyBackend`. */
export interface WebSocketLike {
  readonly readyState: number;
  binaryType?: string;
  addEventListener<K extends WebSocketEventType>(
    type: K,
    listener: (ev: WebSocketEventMap[K]) => void,
  ): void;
  removeEventListener<K extends WebSocketEventType>(
    type: K,
    listener: (ev: WebSocketEventMap[K]) => void,
  ): void;
  send(data: string | Uint8Array | ArrayBuffer): void;
  close(code?: number, reason?: string): void;
}

export type WebSocketFactory = (url: string, protocols?: string | string[]) => WebSocketLike;

export interface WebSocketPtyOptions {
  /** WebSocket endpoint URL (e.g. `ws://127.0.0.1:8787/pty` or `wss://sandbox.example/pty`). */
  readonly url: string;
  /** Optional auth token appended as a query parameter when connecting. */
  readonly token?: string;
  /** Query parameter name used for `token`. @default "token" */
  readonly tokenParam?: string;
  /** Optional WebSocket subprotocol(s) passed as the second `WebSocket` constructor argument. */
  readonly protocols?: string | readonly string[];
  /**
   * Wire framing mode:
   * - `"raw"` (default): UTF-8 text and binary frames carry raw PTY bytes directly.
   * - `"json"`: JSON envelopes `{ type: "input" | "output" | "resize" | "exit", ... }`.
   * @default "raw"
   */
  readonly framing?: WebSocketPtyFraming;
  /**
   * Automatic reconnection policy (`true` for defaults, `false` to disable, or custom options).
   * @default true
   */
  readonly reconnect?: boolean | WebSocketPtyReconnectOptions;
  /**
   * Optional resize frame encoder used when `framing === "raw"` (for bridges that use an
   * in-band resize prefix in raw mode). Ignored in `"json"` mode where `{ type: "resize" }` is used.
   */
  readonly encodeResize?: (cols: number, rows: number) => string | Uint8Array | null;
  /** Optional display name for `TerminalBackend.name`. @default "ws-pty" */
  readonly name?: string;
  /** Suppress terminal status banners (exit / disconnect notices). @default false */
  readonly silent?: boolean;
  /** Status lifecycle callback for UI badges and reconnect indicators. */
  readonly onStatusChange?: (status: WebSocketPtyStatus, detail?: string) => void;
  /** Fired when a `"json"` framed PTY emits `{ type: "exit", ... }`. */
  readonly onExit?: (code: number, signal?: string, reason?: string) => void;
  /** Optional custom `WebSocket` factory (primarily for tests or custom transports). */
  readonly webSocket?: WebSocketFactory;
}

export interface WebSocketPtyBackend extends TerminalBackend {
  /** Returns the current connection status. */
  status(): WebSocketPtyStatus;
}

interface ResolvedReconnectConfig {
  readonly enabled: boolean;
  readonly maxRetries: number;
  readonly initialDelayMs: number;
  readonly maxDelayMs: number;
  readonly factor: number;
}

const WS_OPEN = 1;
const TEXT_DECODER = new TextDecoder();

function resolveReconnectConfig(
  opt: boolean | WebSocketPtyReconnectOptions | undefined,
): ResolvedReconnectConfig {
  if (opt === false) {
    return { enabled: false, maxRetries: 0, initialDelayMs: 500, maxDelayMs: 15000, factor: 2 };
  }
  const cfg = typeof opt === "object" ? opt : {};
  return {
    enabled: cfg.enabled ?? true,
    maxRetries: Math.max(0, cfg.maxRetries ?? 5),
    initialDelayMs: Math.max(1, cfg.initialDelayMs ?? 500),
    maxDelayMs: Math.max(1, cfg.maxDelayMs ?? 15000),
    factor: Math.max(1, cfg.factor ?? 2),
  };
}

function buildSocketUrl(rawUrl: string, token: string | undefined, tokenParam: string): string {
  if (!token) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.searchParams.has(tokenParam)) {
      parsed.searchParams.set(tokenParam, token);
    }
    return parsed.toString();
  } catch {
    const sep = rawUrl.includes("?") ? "&" : "?";
    return `${rawUrl}${sep}${encodeURIComponent(tokenParam)}=${encodeURIComponent(token)}`;
  }
}

function defaultWebSocketFactory(url: string, protocols?: string | string[]): WebSocketLike {
  if (typeof WebSocket === "undefined") {
    throw new Error("Global WebSocket is not available in this environment.");
  }
  const ws = protocols !== undefined ? new WebSocket(url, protocols) : new WebSocket(url);
  return ws as unknown as WebSocketLike;
}

function isBlobLike(value: unknown): value is Blob {
  return typeof Blob !== "undefined" && value instanceof Blob;
}

function parseJsonMessage(raw: string): WebSocketPtyMessage | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const rec = parsed as Record<string, unknown>;
    if (rec.type === "output" && typeof rec.data === "string") {
      const encoding =
        rec.encoding === "base64" ? "base64" : rec.encoding === "utf8" ? "utf8" : undefined;
      return { type: "output", data: rec.data, encoding };
    }
    if (rec.type === "exit") {
      return {
        type: "exit",
        code: typeof rec.code === "number" ? rec.code : undefined,
        signal: typeof rec.signal === "string" ? rec.signal : undefined,
        reason: typeof rec.reason === "string" ? rec.reason : undefined,
      };
    }
    if (rec.type === "resize" && typeof rec.cols === "number" && typeof rec.rows === "number") {
      return { type: "resize", cols: rec.cols, rows: rec.rows };
    }
    if (rec.type === "input" && typeof rec.data === "string") {
      const encoding =
        rec.encoding === "base64" ? "base64" : rec.encoding === "utf8" ? "utf8" : undefined;
      return { type: "input", data: rec.data, encoding };
    }
    return null;
  } catch {
    return null;
  }
}

function describeClose(ev: WebSocketCloseEventLike): string {
  const parts: string[] = [];
  if (typeof ev.code === "number") parts.push(`code ${ev.code}`);
  if (ev.reason) parts.push(ev.reason);
  return parts.join(": ") || "connection closed";
}

function describeError(ev: WebSocketErrorEventLike): string {
  if (typeof ev.message === "string" && ev.message.length > 0) return ev.message;
  if (ev.error instanceof Error && ev.error.message.length > 0) return ev.error.message;
  return "WebSocket connection error";
}

/**
 * Tier 2 `TerminalBackend` that bridges `<Terminal />` to a local companion daemon
 * (e.g. `pact ide-bridge` on `ws://localhost:...`) or a remote Firecracker PTY over WebSocket.
 */
export function createWebSocketPtyBackend(options: WebSocketPtyOptions): WebSocketPtyBackend {
  const framing: WebSocketPtyFraming = options.framing ?? "raw";
  const reconnectCfg = resolveReconnectConfig(options.reconnect);
  const tokenParam = options.tokenParam ?? "token";
  const wsFactory = options.webSocket ?? defaultWebSocketFactory;
  const silent = options.silent ?? false;

  let currentStatus: WebSocketPtyStatus = "disconnected";
  let activeWs: WebSocketLike | undefined;
  let detachActiveSocketListeners: (() => void) | undefined;
  let activeIo: TerminalIO | undefined;
  let unsubData: (() => void) | undefined;
  let unsubBinary: (() => void) | undefined;
  let unsubResize: (() => void) | undefined;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  let runSeq = 0;
  let retryCount = 0;
  let remoteExited = false;
  let pendingCols = 0;
  let pendingRows = 0;
  let lastSentCols = 0;
  let lastSentRows = 0;

  function setStatus(next: WebSocketPtyStatus, detail?: string): void {
    currentStatus = next;
    options.onStatusChange?.(next, detail);
  }

  function clearReconnectTimer(): void {
    if (reconnectTimer !== undefined) {
      clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
    }
  }

  function detachSocket(ws: WebSocketLike | undefined, closeReason?: string): void {
    detachActiveSocketListeners?.();
    detachActiveSocketListeners = undefined;
    if (!ws) return;
    if (closeReason !== undefined) {
      try {
        ws.close(1000, closeReason);
      } catch {
        // Ignore close errors on already-closed sockets.
      }
    }
  }

  function sendResize(cols: number, rows: number): void {
    if (cols <= 0 || rows <= 0) return;
    pendingCols = cols;
    pendingRows = rows;
    if (!activeWs || activeWs.readyState !== WS_OPEN) return;
    if (cols === lastSentCols && rows === lastSentRows) return;

    if (framing === "json") {
      const msg: WebSocketPtyResizeMessage = { type: "resize", cols, rows };
      activeWs.send(JSON.stringify(msg));
      lastSentCols = cols;
      lastSentRows = rows;
    } else if (options.encodeResize) {
      const frame = options.encodeResize(cols, rows);
      if (frame !== null) {
        activeWs.send(frame);
        lastSentCols = cols;
        lastSentRows = rows;
      }
    }
  }

  function sendTextInput(data: string): void {
    if (!activeWs || activeWs.readyState !== WS_OPEN) return;
    if (framing === "json") {
      const msg: WebSocketPtyInputMessage = { type: "input", data };
      activeWs.send(JSON.stringify(msg));
    } else {
      activeWs.send(data);
    }
  }

  function sendBinaryInput(data: Uint8Array): void {
    if (!activeWs || activeWs.readyState !== WS_OPEN) return;
    if (framing === "json") {
      const msg: WebSocketPtyInputMessage = {
        type: "input",
        data: bytesToBase64(data),
        encoding: "base64",
      };
      activeWs.send(JSON.stringify(msg));
    } else {
      activeWs.send(data);
    }
  }

  function handleJsonFrame(text: string, io: TerminalIO): void {
    const msg = parseJsonMessage(text);
    if (!msg) return;
    if (msg.type === "output") {
      if (msg.encoding === "base64") {
        try {
          io.write(base64ToBytes(msg.data));
        } catch {
          // Ignore malformed base64 frames.
        }
      } else {
        io.write(msg.data);
      }
    } else if (msg.type === "exit") {
      remoteExited = true;
      const code = msg.code ?? 0;
      if (!silent) {
        const suffix = msg.signal ? `, signal ${msg.signal}` : "";
        io.writeln(ansi.dim(`\r\n[pty] Process exited (code ${code}${suffix})`));
      }
      options.onExit?.(code, msg.signal, msg.reason);
    }
  }

  function handleIncomingPayload(payload: unknown, io: TerminalIO, runId: number): void {
    if (framing === "json") {
      if (typeof payload === "string") {
        handleJsonFrame(payload, io);
      } else if (payload instanceof Uint8Array) {
        handleJsonFrame(TEXT_DECODER.decode(payload), io);
      } else if (payload instanceof ArrayBuffer) {
        handleJsonFrame(TEXT_DECODER.decode(new Uint8Array(payload)), io);
      } else if (isBlobLike(payload)) {
        void payload.text().then((text) => {
          if (runId === runSeq) handleJsonFrame(text, io);
        });
      }
      return;
    }

    if (typeof payload === "string") {
      io.write(payload);
    } else if (payload instanceof Uint8Array) {
      io.write(payload);
    } else if (payload instanceof ArrayBuffer) {
      io.write(new Uint8Array(payload));
    } else if (isBlobLike(payload)) {
      void payload.arrayBuffer().then((buf) => {
        if (runId === runSeq) io.write(new Uint8Array(buf));
      });
    }
  }

  function cleanupRun(emitDisconnected: boolean): void {
    clearReconnectTimer();
    unsubData?.();
    unsubData = undefined;
    unsubBinary?.();
    unsubBinary = undefined;
    unsubResize?.();
    unsubResize = undefined;
    const prevWs = activeWs;
    activeWs = undefined;
    activeIo = undefined;
    detachSocket(prevWs, "disposed");
    if (emitDisconnected && currentStatus !== "disconnected") {
      setStatus("disconnected");
    }
  }

  function openSocket(io: TerminalIO, runId: number): void {
    if (runId !== runSeq) return;
    clearReconnectTimer();
    detachSocket(activeWs, "reconnecting");
    activeWs = undefined;

    const targetUrl = buildSocketUrl(options.url, options.token, tokenParam);
    const protocols =
      options.protocols === undefined
        ? undefined
        : typeof options.protocols === "string"
          ? options.protocols
          : [...options.protocols];

    if (retryCount === 0) {
      setStatus("connecting", targetUrl);
    }

    let socket: WebSocketLike;
    try {
      socket = wsFactory(targetUrl, protocols);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus("error", msg);
      if (!silent) {
        io.writeln(ansi.red(`[pty] Failed to connect: ${msg}`));
      }
      return;
    }

    try {
      socket.binaryType = "arraybuffer";
    } catch {
      // Some minimal WebSocket implementations do not allow mutating binaryType.
    }

    activeWs = socket;

    function handleOpen(): void {
      if (runId !== runSeq || socket !== activeWs) return;
      retryCount = 0;
      lastSentCols = 0;
      lastSentRows = 0;
      setStatus("connected", targetUrl);
      const dims = io.getDimensions();
      const cols = pendingCols > 0 ? pendingCols : dims.cols;
      const rows = pendingRows > 0 ? pendingRows : dims.rows;
      sendResize(cols, rows);
    }

    function handleMessage(ev: WebSocketMessageEventLike): void {
      if (runId !== runSeq || socket !== activeWs) return;
      handleIncomingPayload(ev.data, io, runId);
    }

    function handleError(ev: WebSocketErrorEventLike): void {
      if (runId !== runSeq || socket !== activeWs) return;
      setStatus("error", describeError(ev));
    }

    function handleClose(ev: WebSocketCloseEventLike): void {
      if (runId !== runSeq || socket !== activeWs) return;
      detachSocket(socket);
      activeWs = undefined;
      const detail = describeClose(ev);

      if (remoteExited) {
        setStatus("disconnected", detail);
        return;
      }

      if (reconnectCfg.enabled && retryCount < reconnectCfg.maxRetries) {
        retryCount++;
        const delay = Math.min(
          reconnectCfg.maxDelayMs,
          Math.round(reconnectCfg.initialDelayMs * Math.pow(reconnectCfg.factor, retryCount - 1)),
        );
        setStatus("reconnecting", `attempt ${retryCount}/${reconnectCfg.maxRetries} in ${delay}ms`);
        reconnectTimer = setTimeout(() => {
          reconnectTimer = undefined;
          if (runId === runSeq && activeIo) {
            openSocket(activeIo, runId);
          }
        }, delay);
        return;
      }

      setStatus("disconnected", detail);
      if (!silent) {
        io.writeln(ansi.dim(`\r\n[pty] Disconnected (${detail})`));
      }
    }

    socket.addEventListener("open", handleOpen);
    socket.addEventListener("message", handleMessage);
    socket.addEventListener("error", handleError);
    socket.addEventListener("close", handleClose);

    detachActiveSocketListeners = () => {
      socket.removeEventListener("open", handleOpen);
      socket.removeEventListener("message", handleMessage);
      socket.removeEventListener("error", handleError);
      socket.removeEventListener("close", handleClose);
    };
  }

  return {
    name: options.name ?? "ws-pty",
    status() {
      return currentStatus;
    },
    start(io: TerminalIO) {
      cleanupRun(false);
      const runId = ++runSeq;
      retryCount = 0;
      remoteExited = false;
      pendingCols = 0;
      pendingRows = 0;
      lastSentCols = 0;
      lastSentRows = 0;
      activeIo = io;

      unsubData = io.onData((data) => {
        if (runId === runSeq) sendTextInput(data);
      });
      unsubBinary = io.onBinary?.((data) => {
        if (runId === runSeq) sendBinaryInput(data);
      });
      unsubResize = io.onResize(({ cols, rows }) => {
        if (runId === runSeq) sendResize(cols, rows);
      });

      openSocket(io, runId);
    },
    resize(cols: number, rows: number) {
      sendResize(cols, rows);
    },
    dispose() {
      runSeq++;
      cleanupRun(true);
    },
  };
}

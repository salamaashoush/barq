import { IS_STATIC, asset } from "../gallery/asset.ts";

/**
 * A client for the room server `createWebSocketRooms` serves at `/api/room`:
 * every frame is a 4-byte big-endian header length, the JSON header, then the
 * body. The gallery's bodies are JSON too, and are not encrypted, since the
 * room is a demo between a reader's own tabs.
 *
 * On static builds (`BARQ_STATIC=1`), uses `BroadcastChannel` directly so tabs
 * still talk to each other with zero WebSocket requests.
 */

export interface Room<T> {
  /** To everyone else in the room; `volatile` for what may be dropped, such as typing. */
  send(body: T, volatile?: boolean): void;
  close(): void;
}

export interface RoomHandlers<T> {
  message(body: T, from: string): void;
  /** Who is in the room, this tab included, whenever that changes. */
  peers?(ids: readonly string[], self: string): void;
  status?(status: "connecting" | "open" | "closed"): void;
}

type LocalRoomPacket<T> =
  | { type: "join"; from: string }
  | { type: "here"; from: string }
  | { type: "leave"; from: string }
  | { type: "broadcast"; from: string; body: T };

function joinLocalRoom<T>(name: string, handlers: RoomHandlers<T>): Room<T> {
  const self =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `tab-${Math.random().toString(36).slice(2)}`;
  const peers = new Set<string>([self]);

  function notifyPeers(): void {
    handlers.peers?.([...peers], self);
  }

  if (typeof BroadcastChannel === "undefined") {
    handlers.status?.("open");
    notifyPeers();
    return {
      send() {},
      close() {
        handlers.status?.("closed");
      },
    };
  }

  const channel = new BroadcastChannel(`barq-arc-room:${name}`);
  let closed = false;

  function post(packet: LocalRoomPacket<T>): void {
    // BroadcastChannel.postMessage takes only a message (same-origin by spec, no targetOrigin).
    // oxlint-disable-next-line unicorn/require-post-message-target-origin
    channel.postMessage(packet);
  }

  channel.addEventListener("message", (event: MessageEvent<LocalRoomPacket<T>>) => {
    const packet = event.data;
    if (packet === null || typeof packet !== "object" || packet.from === self) return;
    switch (packet.type) {
      case "join":
        peers.add(packet.from);
        post({ type: "here", from: self });
        notifyPeers();
        break;
      case "here":
        peers.add(packet.from);
        notifyPeers();
        break;
      case "leave":
        peers.delete(packet.from);
        notifyPeers();
        break;
      case "broadcast":
        handlers.message(packet.body, packet.from);
        break;
    }
  });

  function leave(): void {
    if (closed) return;
    closed = true;
    post({ type: "leave", from: self });
    channel.close();
    handlers.status?.("closed");
  }

  window.addEventListener("pagehide", leave, { once: true });
  handlers.status?.("open");
  notifyPeers();
  post({ type: "join", from: self });

  return {
    send(body) {
      if (!closed) {
        post({ type: "broadcast", from: self, body });
      }
    },
    close() {
      window.removeEventListener("pagehide", leave);
      leave();
    },
  };
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function frame(header: object, body?: unknown): Uint8Array<ArrayBuffer> {
  const head = encoder.encode(JSON.stringify(header));
  const tail = body === undefined ? new Uint8Array() : encoder.encode(JSON.stringify(body));
  const out = new Uint8Array(4 + head.byteLength + tail.byteLength);
  new DataView(out.buffer).setUint32(0, head.byteLength);
  out.set(head, 4);
  out.set(tail, 4 + head.byteLength);
  return out;
}

interface RoomFrame {
  header: FrameHeader;
  body: string;
}

interface FrameHeader {
  type: string;
  [key: string]: unknown;
}

function unframe(bytes: Uint8Array): RoomFrame {
  const length = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
  return {
    header: JSON.parse(decoder.decode(bytes.subarray(4, 4 + length))) as FrameHeader,
    body: decoder.decode(bytes.subarray(4 + length)),
  };
}

export function joinRoom<T>(name: string, handlers: RoomHandlers<T>): Room<T> {
  if (IS_STATIC) return joinLocalRoom(name, handlers);

  const url = new URL(asset("/api/room"), location.href);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(url);
  socket.binaryType = "arraybuffer";
  let self = "";
  handlers.status?.("connecting");

  socket.addEventListener("message", (event: MessageEvent<ArrayBuffer>) => {
    const { header, body } = unframe(new Uint8Array(event.data));
    switch (header.type) {
      case "hello":
        self = String(header["id"]);
        socket.send(frame({ type: "join", room: name }));
        handlers.status?.("open");
        break;
      case "room-user-change":
        handlers.peers?.(header["peers"] as string[], self);
        break;
      case "broadcast":
        handlers.message(JSON.parse(body) as T, String(header["from"]));
        break;
      default:
        break;
    }
  });
  socket.addEventListener("close", () => handlers.status?.("closed"));

  return {
    send(body, volatile = false) {
      if (socket.readyState === WebSocket.OPEN)
        socket.send(frame({ type: "broadcast", volatile }, body));
    },
    close() {
      socket.close();
    },
  };
}

/**
 * Lightweight virtual browser shims for common Node.js builtins (`process`,
 * `events`, `path`, `buffer` and their `node:*` equivalents). Used ONLY as a
 * fallback when no workspace file, import map entry, `tsconfig.json` alias, or
 * installed/hosted npm package provides them.
 */

export const NODE_SHIM_PREFIX = "@shim/";

export interface NodeBuiltinShim {
  readonly path: string;
  readonly code: string;
}

const PROCESS_SHIM = `const existing =
  typeof globalThis.process === "object" && globalThis.process !== null
    ? globalThis.process
    : undefined;
export const env = existing && existing.env ? existing.env : { NODE_ENV: "development" };
if (env.NODE_ENV === undefined) env.NODE_ENV = "development";
export const argv = existing && Array.isArray(existing.argv) ? existing.argv : [];
export const platform = existing && typeof existing.platform === "string" ? existing.platform : "browser";
export const browser = true;
export const version = existing && typeof existing.version === "string" ? existing.version : "";
export const versions = existing && existing.versions ? existing.versions : {};
export function cwd() {
  return "/";
}
export function nextTick(fn, ...args) {
  queueMicrotask(() => fn(...args));
}
export function hrtime(prev) {
  const ms = performance.now();
  let sec = Math.floor(ms / 1000);
  let nano = Math.floor((ms % 1000) * 1e6);
  if (prev) {
    sec -= prev[0];
    nano -= prev[1];
    if (nano < 0) {
      sec -= 1;
      nano += 1e9;
    }
  }
  return [sec, nano];
}
hrtime.bigint = function bigint() {
  return BigInt(Math.round(performance.now() * 1e6));
};
const processObj = existing ?? { env, argv, platform, browser, version, versions, cwd, nextTick, hrtime };
if (!existing) globalThis.process = processObj;
export default processObj;
`;

const EVENTS_SHIM = `export class EventEmitter {
  constructor() {
    this._events = new Map();
    this._maxListeners = 10;
  }
  setMaxListeners(n) {
    this._maxListeners = n;
    return this;
  }
  getMaxListeners() {
    return this._maxListeners;
  }
  on(event, listener) {
    let list = this._events.get(event);
    if (!list) {
      list = [];
      this._events.set(event, list);
    }
    list.push(listener);
    return this;
  }
  addListener(event, listener) {
    return this.on(event, listener);
  }
  prependListener(event, listener) {
    let list = this._events.get(event);
    if (!list) {
      list = [];
      this._events.set(event, list);
    }
    list.unshift(listener);
    return this;
  }
  once(event, listener) {
    const wrapped = (...args) => {
      this.off(event, wrapped);
      listener.apply(this, args);
    };
    wrapped.listener = listener;
    return this.on(event, wrapped);
  }
  prependOnceListener(event, listener) {
    const wrapped = (...args) => {
      this.off(event, wrapped);
      listener.apply(this, args);
    };
    wrapped.listener = listener;
    return this.prependListener(event, wrapped);
  }
  off(event, listener) {
    const list = this._events.get(event);
    if (!list) return this;
    const idx = list.findIndex((fn) => fn === listener || fn.listener === listener);
    if (idx !== -1) list.splice(idx, 1);
    if (list.length === 0) this._events.delete(event);
    return this;
  }
  removeListener(event, listener) {
    return this.off(event, listener);
  }
  removeAllListeners(event) {
    if (event === undefined) this._events.clear();
    else this._events.delete(event);
    return this;
  }
  emit(event, ...args) {
    const list = this._events.get(event);
    if (!list || list.length === 0) {
      if (event === "error") {
        throw args[0] instanceof Error ? args[0] : new Error("Unhandled error event");
      }
      return false;
    }
    for (const fn of list.slice()) fn.apply(this, args);
    return true;
  }
  listeners(event) {
    const list = this._events.get(event);
    return list ? list.map((fn) => fn.listener ?? fn) : [];
  }
  listenerCount(event) {
    return this._events.get(event)?.length ?? 0;
  }
  eventNames() {
    return [...this._events.keys()];
  }
}
EventEmitter.EventEmitter = EventEmitter;
export default EventEmitter;
`;

const PATH_SHIM = `export const sep = "/";
export const delimiter = ":";

export function isAbsolute(p) {
  return typeof p === "string" && p.startsWith("/");
}

export function normalize(p) {
  if (!p) return ".";
  const abs = p.startsWith("/");
  const trailing = p.endsWith("/");
  const out = [];
  for (const part of p.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (out.length > 0 && out[out.length - 1] !== "..") out.pop();
      else if (!abs) out.push("..");
    } else {
      out.push(part);
    }
  }
  let res = out.join("/");
  if (!res && !abs) res = ".";
  if (res && trailing && res !== ".") res += "/";
  return abs ? "/" + res : res;
}

export function join(...parts) {
  const nonEmpty = parts.filter((part) => part !== "");
  if (nonEmpty.length === 0) return ".";
  return normalize(nonEmpty.join("/"));
}

export function resolve(...parts) {
  let acc = "";
  let abs = false;
  for (let i = parts.length - 1; i >= 0 && !abs; i--) {
    const seg = parts[i];
    if (!seg) continue;
    acc = acc ? seg + "/" + acc : seg;
    abs = seg.startsWith("/");
  }
  const normalized = normalize(abs ? acc : "/" + acc);
  return normalized.length > 1 && normalized.endsWith("/") ? normalized.slice(0, -1) : normalized;
}

export function dirname(p) {
  if (!p) return ".";
  const abs = p.startsWith("/");
  let end = p.length;
  while (end > 1 && p[end - 1] === "/") end -= 1;
  const slash = p.lastIndexOf("/", end - 1);
  if (slash === -1) return ".";
  if (slash === 0) return "/";
  let trimmed = slash;
  while (trimmed > 1 && p[trimmed - 1] === "/") trimmed -= 1;
  return abs && trimmed === 0 ? "/" : p.slice(0, trimmed);
}

export function basename(p, ext) {
  if (!p) return "";
  let end = p.length;
  while (end > 0 && p[end - 1] === "/") end -= 1;
  if (end === 0) return "";
  const slash = p.lastIndexOf("/", end - 1);
  let base = p.slice(slash + 1, end);
  if (ext && base.endsWith(ext) && base.length > ext.length) {
    base = base.slice(0, base.length - ext.length);
  }
  return base;
}

export function extname(p) {
  const base = basename(p);
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return "";
  return base.slice(dot);
}

export const posix = { sep, delimiter, isAbsolute, normalize, join, resolve, dirname, basename, extname };
posix.posix = posix;
export default posix;
`;

const BUFFER_SHIM = `const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function decodeHex(str) {
  const len = Math.floor(str.length / 2);
  const out = new Uint8Array(len);
  let count = 0;
  for (let i = 0; i < len; i++) {
    const byte = Number.parseInt(str.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(byte)) break;
    out[count++] = byte;
  }
  return count === len ? out : out.subarray(0, count);
}

function encodeHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function decodeBase64(str) {
  const clean = str.replace(/-/g, "+").replace(/_/g, "/").replace(/\\s+/g, "");
  const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function encodeBase64(bytes, urlSafe) {
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  const encoded = btoa(bin);
  return urlSafe ? encoded.replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/, "") : encoded;
}

function stringToBytes(str, encoding) {
  const enc = (encoding ?? "utf8").toLowerCase();
  if (enc === "utf8" || enc === "utf-8") return textEncoder.encode(str);
  if (enc === "hex") return decodeHex(str);
  if (enc === "base64" || enc === "base64url") return decodeBase64(str);
  if (enc === "latin1" || enc === "binary" || enc === "ascii") {
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
    return out;
  }
  return textEncoder.encode(str);
}

export class Buffer extends Uint8Array {
  static from(value, encodingOrOffset, length) {
    if (typeof value === "string") {
      const bytes = stringToBytes(value, typeof encodingOrOffset === "string" ? encodingOrOffset : "utf8");
      return new Buffer(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }
    if (value instanceof ArrayBuffer) {
      const offset = typeof encodingOrOffset === "number" ? encodingOrOffset : 0;
      const bytes = length === undefined ? new Uint8Array(value, offset) : new Uint8Array(value, offset, length);
      return new Buffer(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }
    if (ArrayBuffer.isView(value)) {
      const copy = new Uint8Array(value.buffer, value.byteOffset, value.byteLength).slice();
      return new Buffer(copy.buffer, copy.byteOffset, copy.byteLength);
    }
    const copy = Uint8Array.from(value);
    return new Buffer(copy.buffer, copy.byteOffset, copy.byteLength);
  }
  static alloc(size, fill, encoding) {
    const buf = new Buffer(size);
    if (fill !== undefined) {
      if (typeof fill === "number") buf.fill(fill & 0xff);
      else {
        const pattern = typeof fill === "string" ? stringToBytes(fill, encoding) : new Uint8Array(fill);
        if (pattern.length > 0) {
          for (let i = 0; i < buf.length; i++) buf[i] = pattern[i % pattern.length];
        }
      }
    }
    return buf;
  }
  static allocUnsafe(size) {
    return new Buffer(size);
  }
  static isBuffer(value) {
    return value instanceof Buffer;
  }
  static byteLength(value, encoding) {
    if (typeof value === "string") return stringToBytes(value, encoding).byteLength;
    return value.byteLength;
  }
  static concat(list, totalLength) {
    const total = totalLength ?? list.reduce((sum, item) => sum + item.byteLength, 0);
    const out = new Buffer(total);
    let offset = 0;
    for (const item of list) {
      if (offset >= total) break;
      const view = item instanceof Uint8Array ? item : new Uint8Array(item.buffer, item.byteOffset, item.byteLength);
      const take = Math.min(view.length, total - offset);
      out.set(view.subarray(0, take), offset);
      offset += take;
    }
    return out;
  }
  toString(encoding = "utf8", start = 0, end = this.length) {
    const view = this.subarray(start, end);
    const enc = String(encoding).toLowerCase();
    if (enc === "utf8" || enc === "utf-8") return textDecoder.decode(view);
    if (enc === "hex") return encodeHex(view);
    if (enc === "base64") return encodeBase64(view, false);
    if (enc === "base64url") return encodeBase64(view, true);
    if (enc === "latin1" || enc === "binary" || enc === "ascii") {
      let out = "";
      for (let i = 0; i < view.length; i++) out += String.fromCharCode(view[i]);
      return out;
    }
    return textDecoder.decode(view);
  }
  equals(other) {
    if (!(other instanceof Uint8Array) || this.length !== other.length) return false;
    for (let i = 0; i < this.length; i++) if (this[i] !== other[i]) return false;
    return true;
  }
  write(str, offsetOrEncoding, lengthOrEncoding, encoding) {
    let offset = 0;
    let length = this.length;
    let enc = "utf8";
    if (typeof offsetOrEncoding === "string") {
      enc = offsetOrEncoding;
    } else if (typeof offsetOrEncoding === "number") {
      offset = offsetOrEncoding;
      if (typeof lengthOrEncoding === "string") enc = lengthOrEncoding;
      else if (typeof lengthOrEncoding === "number") {
        length = lengthOrEncoding;
        if (typeof encoding === "string") enc = encoding;
      }
    }
    const bytes = stringToBytes(str, enc);
    const take = Math.min(bytes.length, length, Math.max(0, this.length - offset));
    this.set(bytes.subarray(0, take), offset);
    return take;
  }
  toJSON() {
    return { type: "Buffer", data: [...this] };
  }
}

export default { Buffer };
`;

const SHIMS: Readonly<Record<string, NodeBuiltinShim>> = {
  process: { path: `${NODE_SHIM_PREFIX}process.js`, code: PROCESS_SHIM },
  events: { path: `${NODE_SHIM_PREFIX}events.js`, code: EVENTS_SHIM },
  path: { path: `${NODE_SHIM_PREFIX}path.js`, code: PATH_SHIM },
  buffer: { path: `${NODE_SHIM_PREFIX}buffer.js`, code: BUFFER_SHIM },
};

/** Built-in browser shim for `process`, `events`, `path`, `buffer` (with or without `node:` prefix). */
export function nodeBuiltinShim(specifier: string): NodeBuiltinShim | undefined {
  const bare = specifier.startsWith("node:") ? specifier.slice(5) : specifier;
  return SHIMS[bare];
}

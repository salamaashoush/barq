import { type Signal, createRenderEffect, createSignal } from "@barqjs/core";
import { isServer } from "@barqjs/web";
import { on } from "./event.ts";

export interface PersistOptions<T> {
  /** Defaults to `localStorage`. Pass `sessionStorage`, or your own implementation. */
  storage?: Storage;
  serialize?: (value: T) => string;
  deserialize?: (raw: string) => T;
  /**
   * Follow writes from other tabs through the `storage` event. On by default,
   * and only meaningful for a real `Storage`, which is the only thing that
   * fires it.
   */
  sync?: boolean;
  /**
   * Called when reading or writing throws. A full quota and a blocked
   * third-party context both throw on `setItem`, and neither should take a
   * render down; without a handler they are swallowed.
   */
  onError?: (error: unknown, phase: "read" | "write") => void;
}

/**
 * A signal backed by web storage.
 *
 * Reads once at creation and writes on every change afterwards. The initial
 * value is not written back, so a key that was never set stays unset until
 * something changes it — which is what makes `Object.keys(localStorage)` stay
 * meaningful.
 *
 * ```ts
 * const [theme, setTheme] = persisted("theme", "system");
 * setTheme("dark"); // and it is still dark on the next load
 * ```
 */
function defaultStorage(
  read: () => Storage,
  onError?: (error: unknown, phase: "read" | "write") => void,
): Storage | undefined {
  if (isServer) return undefined;
  try {
    return read();
  } catch (error) {
    onError?.(error, "read");
    return undefined;
  }
}

function persistWith<T>(
  key: string,
  initial: T,
  fallback: () => Storage,
  options?: PersistOptions<T>,
): Signal<T> {
  const fail = options?.onError;
  const store = options?.storage ?? defaultStorage(fallback, fail);
  const serialize = options?.serialize ?? (JSON.stringify as (value: T) => string);
  const deserialize = options?.deserialize ?? (JSON.parse as (raw: string) => T);

  let start = initial;
  if (store !== undefined) {
    try {
      const raw = store.getItem(key);
      if (raw !== null) start = deserialize(raw);
    } catch (error) {
      fail?.(error, "read");
    }
  }

  const signal = createSignal<T>(start as Exclude<T, Function>);
  if (store === undefined) return signal;
  const [value, setValue] = signal;

  /**
   * What storage is known to hold.
   *
   * A flag set around the write from another tab cannot do this job: the effect
   * that mirrors the signal runs on the next flush, by which point the flag is
   * long back down, and the value another tab just wrote would be written
   * straight back. Comparing the serialised form answers both questions at
   * once — it is also what keeps the initial value from being written when
   * nothing has changed.
   */
  let mirrored: string | undefined;
  try {
    mirrored = serialize(start);
  } catch (error) {
    fail?.(error, "write");
  }

  createRenderEffect(
    () => value(),
    (next) => {
      try {
        const raw = serialize(next);
        if (raw === mirrored) return;
        // After the write, not before: a full quota throws, and storage does not
        // hold what the throw prevented it from holding.
        store.setItem(key, raw);
        mirrored = raw;
      } catch (error) {
        fail?.(error, "write");
      }
    },
  );

  if (options?.sync !== false && !isServer) {
    on(window, "storage", (event) => {
      if (event.key !== key || event.storageArea !== store) return;
      try {
        if (event.newValue === null) {
          mirrored = serialize(initial);
          setValue(() => initial);
        } else {
          mirrored = event.newValue;
          const next = deserialize(event.newValue);
          setValue(() => next);
        }
      } catch (error) {
        fail?.(error, "read");
      }
    });
  }

  return signal;
}

/**
 * A signal backed by web storage.
 *
 * Reads once at creation and writes on every change afterwards. The initial
 * value is not written back, so a key that was never set stays unset until
 * something changes it — which is what makes `Object.keys(localStorage)` stay
 * meaningful.
 *
 * ```ts
 * const [theme, setTheme] = persisted("theme", "system");
 * setTheme("dark"); // and it is still dark on the next load
 * ```
 */
export function persisted<T>(key: string, initial: T, options?: PersistOptions<T>): Signal<T> {
  return persistWith(key, initial, () => localStorage, options);
}

/** {@link persisted} against `sessionStorage`. */
export function persistedSession<T>(
  key: string,
  initial: T,
  options?: Omit<PersistOptions<T>, "storage">,
): Signal<T> {
  return persistWith(key, initial, () => sessionStorage, options);
}

/**
 * Remove a persisted key and every signal's memory of it.
 *
 * A bare `localStorage.removeItem` leaves any live {@link persisted} signal
 * holding the old value, because nothing in this tab hears its own `storage`
 * event. This writes through the same channel, so the signal follows.
 */
export function clearPersisted(key: string, storage?: Storage): void {
  const store = storage ?? defaultStorage(() => localStorage);
  if (store === undefined) return;
  try {
    const previous = store.getItem(key);
    store.removeItem(key);
    if (isServer) return;
    window.dispatchEvent(
      new StorageEvent("storage", { key, oldValue: previous, newValue: null, storageArea: store }),
    );
  } catch {
    // Storage access can throw in restricted browser contexts.
  }
}

/** The current value without subscribing, for code outside a reactive scope. */
export function peekPersisted<T>(key: string, fallback: T, storage?: Storage): T {
  const store = storage ?? defaultStorage(() => localStorage);
  if (store === undefined) return fallback;
  try {
    const raw = store.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

/**
 * Structured values by key, which a `Storage` cannot hold: anything structured
 * clone copies, of any size the origin's quota allows.
 */
export interface KeyValueStore {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

/** A {@link KeyValueStore} that lasts as long as the page. */
export function memoryKeyValueStore(): KeyValueStore {
  const entries = new Map<string, unknown>();
  return {
    get: async <T>(key: string) => entries.get(key) as T | undefined,
    set: async (key, value) => {
      entries.set(key, value);
    },
    delete: async (key) => {
      entries.delete(key);
    },
  };
}

const ENTRIES = "entries";

function idbRequest<T>(open: () => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const pending = open();
    pending.addEventListener("success", () => resolve(pending.result));
    pending.addEventListener("error", () =>
      reject(pending.error ?? new Error("IndexedDB request failed")),
    );
  });
}

/**
 * A {@link KeyValueStore} in the IndexedDB database `name` of the page's
 * origin, which outlives the visit. Where IndexedDB cannot open (the server,
 * a private window that refuses storage) it keeps values in memory instead.
 *
 * ```ts
 * const store = indexedKeyValueStore("my-app");
 * await store.set("log", entries);
 * const log = (await store.get<Entry[]>("log")) ?? [];
 * ```
 */
export function indexedKeyValueStore(name: string): KeyValueStore {
  const fallback = memoryKeyValueStore();
  const database: Promise<IDBDatabase | undefined> = new Promise((resolve) => {
    if (isServer || typeof indexedDB === "undefined") {
      resolve(undefined);
      return;
    }
    const opening = indexedDB.open(name, 1);
    opening.addEventListener("upgradeneeded", () => opening.result.createObjectStore(ENTRIES));
    opening.addEventListener("success", () => resolve(opening.result));
    opening.addEventListener("error", () => resolve(undefined));
    opening.addEventListener("blocked", () => resolve(undefined));
  });
  async function store(mode: IDBTransactionMode): Promise<IDBObjectStore | undefined> {
    const db = await database;
    return db?.transaction(ENTRIES, mode).objectStore(ENTRIES);
  }
  return {
    async get<T>(key: string) {
      const entries = await store("readonly");
      if (entries === undefined) return fallback.get<T>(key);
      return (await idbRequest(() => entries.get(key))) as T | undefined;
    },
    async set(key, value) {
      const entries = await store("readwrite");
      if (entries === undefined) return fallback.set(key, value);
      await idbRequest(() => entries.put(value, key));
    },
    async delete(key) {
      const entries = await store("readwrite");
      if (entries === undefined) return fallback.delete(key);
      await idbRequest(() => entries.delete(key));
    },
  };
}

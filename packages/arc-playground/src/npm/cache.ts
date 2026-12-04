/**
 * Where packages are kept between visits: tarballs and their `package.json` by
 * `name@version`, which never change, registry metadata with the time it was
 * fetched, and prebundled dependencies by what they were built from. Values are
 * anything structured clone can copy.
 */
export interface PackageCache {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

/** A cache that lasts as long as the page. */
export function memoryPackageCache(): PackageCache {
  const entries = new Map<string, unknown>();
  return {
    get: async (key) => entries.get(key),
    set: async (key, value) => {
      entries.set(key, value);
    },
    delete: async (key) => {
      entries.delete(key);
    },
  };
}

const STORE = "entries";

function request<T>(open: () => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const pending = open();
    pending.addEventListener("success", () => resolve(pending.result));
    pending.addEventListener("error", () =>
      reject(pending.error ?? new Error("IndexedDB request failed")),
    );
  });
}

/**
 * A cache in an IndexedDB database of the page's origin, so a second visit to
 * a project needs no network. When the database cannot be opened (a private
 * window that refuses storage), it keeps what it is given in memory instead.
 */
export function indexedDbPackageCache(name = "barq-playground-packages"): PackageCache {
  const fallback = memoryPackageCache();
  const database: Promise<IDBDatabase | undefined> = new Promise((resolve) => {
    if (typeof indexedDB === "undefined") {
      resolve(undefined);
      return;
    }
    const opening = indexedDB.open(name, 1);
    opening.addEventListener("upgradeneeded", () => opening.result.createObjectStore(STORE));
    opening.addEventListener("success", () => resolve(opening.result));
    opening.addEventListener("error", () => resolve(undefined));
    opening.addEventListener("blocked", () => resolve(undefined));
  });
  async function store(mode: IDBTransactionMode): Promise<IDBObjectStore | undefined> {
    const db = await database;
    return db?.transaction(STORE, mode).objectStore(STORE);
  }
  return {
    async get(key) {
      const entries = await store("readonly");
      if (entries === undefined) return fallback.get(key);
      return request(() => entries.get(key));
    },
    async set(key, value) {
      const entries = await store("readwrite");
      if (entries === undefined) return fallback.set(key, value);
      await request(() => entries.put(value, key));
    },
    async delete(key) {
      const entries = await store("readwrite");
      if (entries === undefined) return fallback.delete(key);
      await request(() => entries.delete(key));
    },
  };
}

/** Where a project's resolved dependency versions are written, beside its `package.json`. */
export const LOCK_FILE = ".playground/lock.json";

/** One resolved package, by `name@version`. */
export interface LockedPackage {
  /** The tarball, as the registry named it. Absent for a package the host provides. */
  resolved?: string;
  integrity?: string;
  /** The version each dependency it imports resolved to. */
  dependencies?: Readonly<Record<string, string>>;
}

/**
 * The versions a project's imports resolved to, so the project resolves the
 * same everywhere it is opened. `dependencies` are the project's own, by name;
 * `packages` are every package reached, by `name@version`.
 */
export interface Lock {
  lockfileVersion: 1;
  dependencies: Readonly<Record<string, string>>;
  packages: Readonly<Record<string, LockedPackage>>;
}

export const EMPTY_LOCK: Lock = { lockfileVersion: 1, dependencies: {}, packages: {} };

function record(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null) return {};
  const out: Record<string, string> = {};
  for (const [key, one] of Object.entries(value)) if (typeof one === "string") out[key] = one;
  return out;
}

/** A lock file's text as a `Lock`; anything it cannot read as one is an empty lock. */
export function parseLock(text: string | undefined): Lock {
  if (text === undefined) return EMPTY_LOCK;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return EMPTY_LOCK;
  }
  if (typeof raw !== "object" || raw === null) return EMPTY_LOCK;
  const { lockfileVersion, dependencies, packages } = raw as Record<string, unknown>;
  if (lockfileVersion !== 1) return EMPTY_LOCK;
  const locked: Record<string, LockedPackage> = {};
  if (typeof packages === "object" && packages !== null) {
    for (const [id, one] of Object.entries(packages)) {
      if (typeof one !== "object" || one === null) continue;
      const entry = one as Record<string, unknown>;
      const deps = record(entry.dependencies);
      locked[id] = {
        ...(typeof entry.resolved === "string" ? { resolved: entry.resolved } : {}),
        ...(typeof entry.integrity === "string" ? { integrity: entry.integrity } : {}),
        ...(Object.keys(deps).length > 0 ? { dependencies: deps } : {}),
      };
    }
  }
  return { lockfileVersion: 1, dependencies: record(dependencies), packages: locked };
}

function sorted<T>(entries: Readonly<Record<string, T>>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const key of Object.keys(entries).toSorted()) out[key] = entries[key] as T;
  return out;
}

/** A lock as its file's text: keys sorted, two spaces, a final newline, so equal locks are equal text. */
export function formatLock(lock: Lock): string {
  const packages: Record<string, LockedPackage> = {};
  for (const [id, one] of Object.entries(sorted(lock.packages))) {
    packages[id] = {
      ...(one.resolved === undefined ? {} : { resolved: one.resolved }),
      ...(one.integrity === undefined ? {} : { integrity: one.integrity }),
      ...(one.dependencies === undefined || Object.keys(one.dependencies).length === 0
        ? {}
        : { dependencies: sorted(one.dependencies) }),
    };
  }
  return `${JSON.stringify(
    { lockfileVersion: 1, dependencies: sorted(lock.dependencies), packages },
    null,
    2,
  )}\n`;
}

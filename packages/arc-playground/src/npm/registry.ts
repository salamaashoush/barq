import maxSatisfying from "semver/ranges/max-satisfying";
import satisfies from "semver/functions/satisfies";
import validRange from "semver/ranges/valid";

import type { PackageCache } from "./cache.ts";

export const DEFAULT_REGISTRY = "https://registry.npmjs.org";

export interface PackumentDist {
  tarball: string;
  integrity?: string;
  shasum?: string;
}

/** One version as the registry's abbreviated metadata describes it. */
export interface PackumentVersion {
  version: string;
  deprecated?: string;
  dist: PackumentDist;
}

/** A package's abbreviated metadata: what installing it needs. */
export interface Packument {
  name: string;
  "dist-tags": Readonly<Record<string, string>>;
  versions: Readonly<Record<string, PackumentVersion>>;
}

interface CachedPackument {
  packument: Packument;
  /** When it was fetched, and how long the registry said it stays fresh. */
  fetched: number;
  maxAge: number;
}

/** A registry request that did not give what was asked for. */
export class RegistryError extends Error {
  readonly url: string;
  readonly status: number | undefined;
  constructor(message: string, url: string, status?: number) {
    super(message);
    this.name = "RegistryError";
    this.url = url;
    this.status = status;
  }
}

/** The part of `fetch` the registry client uses. */
export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export interface RegistryOptions {
  registry: string;
  cache: PackageCache;
  fetch: Fetch;
  concurrency: number;
}

export interface Registry {
  readonly base: string;
  /** The package's metadata: fresh from the cache, else the registry, else stale from the cache. */
  packument(name: string): Promise<Packument>;
  /** A tarball's bytes, checked against `integrity`. */
  tarball(url: string, integrity: string | undefined, shasum?: string): Promise<Uint8Array>;
}

/** What to ask the registry for: its abbreviated document, which carries only what installs need. */
const ABBREVIATED = "application/vnd.npm.install-v1+json; q=1.0, application/json; q=0.8";

/** Throttled or briefly unavailable: worth asking again after a wait. */
const RETRY_STATUSES = new Set([429, 502, 503, 504]);
const ATTEMPTS = 4;
const FIRST_BACKOFF_MS = 1000;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** `Retry-After` in milliseconds, when the response lets a page read it. */
function retryAfter(response: Response): number | undefined {
  const value = response.headers.get("retry-after");
  if (value === null) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

function maxAgeOf(response: Response): number {
  const found = /max-age=(\d+)/.exec(response.headers.get("cache-control") ?? "");
  return found === null ? 0 : Number(found[1]) * 1000;
}

function encodeName(name: string): string {
  return name.startsWith("@") ? `@${encodeURIComponent(name.slice(1))}` : encodeURIComponent(name);
}

function base64(bytes: ArrayBuffer): string {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function hex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const ALGORITHMS: Readonly<Record<string, string>> = {
  sha512: "SHA-512",
  sha384: "SHA-384",
  sha256: "SHA-256",
  sha1: "SHA-1",
};

async function verify(
  bytes: Uint8Array,
  url: string,
  integrity: string | undefined,
  shasum: string | undefined,
): Promise<void> {
  const data = bytes.slice().buffer;
  for (const one of (integrity ?? "").split(/\s+/)) {
    const dash = one.indexOf("-");
    const algorithm = ALGORITHMS[one.slice(0, dash)];
    if (algorithm === undefined) continue;
    if (base64(await crypto.subtle.digest(algorithm, data)) === one.slice(dash + 1)) return;
    throw new RegistryError(`The tarball does not match its integrity ${one.slice(0, dash)}`, url);
  }
  if (shasum !== undefined && hex(await crypto.subtle.digest("SHA-1", data)) !== shasum) {
    throw new RegistryError("The tarball does not match its shasum", url);
  }
}

/**
 * The registry client. npm documents no request rate, only that a client must
 * expect `429` and that five million requests a month is acceptable use, and
 * its responses carry no quota headers. So requests go `concurrency` at a time;
 * a `429` or a `5xx` gateway answer stops every request until `Retry-After`
 * has passed (when the response exposes it, else a doubling backoff from a
 * second); metadata is reused for its `Cache-Control` `max-age`; tarballs, which
 * never change, are fetched once and kept.
 */
export function registryClient(options: RegistryOptions): Registry {
  const base = options.registry.replace(/\/+$/, "");
  const { cache } = options;
  let running = 0;
  const queue: (() => void)[] = [];
  let pausedUntil = 0;
  const packuments = new Map<string, Promise<Packument>>();

  async function slot<T>(work: () => Promise<T>): Promise<T> {
    if (running >= options.concurrency) await new Promise<void>((resolve) => queue.push(resolve));
    running++;
    try {
      return await work();
    } finally {
      running--;
      queue.shift()?.();
    }
  }

  async function request(url: string, accept?: string): Promise<Response> {
    let backoff = FIRST_BACKOFF_MS;
    for (let attempt = 1; ; attempt++) {
      let response: Response;
      try {
        response = await slot(async () => {
          const paused = pausedUntil - Date.now();
          if (paused > 0) await wait(paused);
          return options.fetch(url, accept === undefined ? {} : { headers: { accept } });
        });
      } catch (error) {
        throw new RegistryError(
          `Could not reach ${new URL(url).origin}: ${error instanceof Error ? error.message : String(error)}`,
          url,
        );
      }
      if (!RETRY_STATUSES.has(response.status) || attempt === ATTEMPTS) return response;
      await response.body?.cancel();
      const delay = retryAfter(response) ?? backoff * (1 + Math.random() / 4);
      backoff *= 2;
      pausedUntil = Math.max(pausedUntil, Date.now() + delay);
    }
  }

  async function fetchPackument(name: string): Promise<Packument> {
    const key = `packument:${base}/${name}`;
    const cached = (await cache.get(key).catch(() => undefined)) as CachedPackument | undefined;
    if (cached !== undefined && Date.now() - cached.fetched < cached.maxAge)
      return cached.packument;
    const url = `${base}/${encodeName(name)}`;
    let response: Response;
    try {
      response = await request(url, ABBREVIATED);
    } catch (error) {
      if (cached !== undefined) return cached.packument;
      throw error;
    }
    if (response.status === 404) {
      throw new RegistryError(`${name} is not in the registry ${base}`, url, 404);
    }
    if (!response.ok) {
      if (cached !== undefined) return cached.packument;
      throw new RegistryError(
        `The registry answered ${String(response.status)} for ${name}`,
        url,
        response.status,
      );
    }
    const packument = (await response.json()) as Packument;
    const entry: CachedPackument = { packument, fetched: Date.now(), maxAge: maxAgeOf(response) };
    await cache.set(key, entry).catch(() => {});
    return packument;
  }

  return {
    base,
    packument(name) {
      let found = packuments.get(name);
      if (found === undefined) {
        found = fetchPackument(name);
        packuments.set(name, found);
        found.catch(() => packuments.delete(name));
      }
      return found;
    },
    async tarball(url, integrity, shasum) {
      const response = await request(url);
      if (!response.ok) {
        throw new RegistryError(
          `The registry answered ${String(response.status)} for ${url}`,
          url,
          response.status,
        );
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      await verify(bytes, url, integrity, shasum);
      return bytes;
    },
  };
}

/** Whether `range` is a semver range rather than a dist-tag such as `latest`. */
export function isSemverRange(range: string): boolean {
  return validRange(range) !== null;
}

/** Whether a version fills a dependency's range; a dist-tag is filled by what was locked for it. */
export function fills(version: string, range: string): boolean {
  return !isSemverRange(range) || satisfies(version, range);
}

/**
 * The version npm installs for `range`: the `latest` tag when it is in range,
 * else the highest version in range that is not deprecated, else the highest
 * in range. A dist-tag picks what it points at.
 */
export function pickVersion(packument: Packument, range: string): string | undefined {
  const wanted = range.trim() === "" ? "*" : range.trim();
  const tags = packument["dist-tags"];
  if (!isSemverRange(wanted)) return tags[wanted];
  const latest = tags.latest;
  if (
    latest !== undefined &&
    packument.versions[latest] !== undefined &&
    satisfies(latest, wanted)
  ) {
    return latest;
  }
  const all = Object.keys(packument.versions);
  const current = all.filter((version) => packument.versions[version]?.deprecated === undefined);
  return maxSatisfying(current, wanted) ?? maxSatisfying(all, wanted) ?? undefined;
}

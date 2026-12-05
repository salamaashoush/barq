import { createSignal, untrack } from "@barqjs/core";
import type { VirtualFsTree } from "@barqjs/arc-workbench/fs";
import { type KeyValueStore, indexedKeyValueStore, persisted } from "@barqjs/primitives/storage";

/** A project as the store lists it, without its files. */
export interface ProjectSummary {
  id: string;
  name: string;
  /** What it was made from: a template's or an example's id, `imported`, `shared`. */
  template?: string;
  /** When it was last saved, in milliseconds since the epoch. */
  updated: number;
  /** How many files it holds. */
  files: number;
}

/** A project with its files, binary ones as bytes. */
export interface SavedProject {
  id: string;
  name: string;
  template?: string;
  updated: number;
  files: VirtualFsTree;
  /** The file open when it was saved. */
  active?: string;
}

export interface ProjectStoreOptions {
  /** Where projects are kept. @default IndexedDB's `arc-projects:<namespace>` */
  store?: KeyValueStore;
}

export interface ProjectStore {
  /** Reactive: every project, the most recently saved first; empty until read. */
  list(): readonly ProjectSummary[];
  /** Reads the list again: after another tab saved. */
  refresh(): Promise<readonly ProjectSummary[]>;
  load(id: string): Promise<SavedProject | undefined>;
  /** Saves a project, `updated` set to now; returns what was saved. */
  save(project: Omit<SavedProject, "updated">): Promise<SavedProject>;
  rename(id: string, name: string): Promise<void>;
  /** A copy under a new id; `name` defaults to the original's with "copy" after it. */
  duplicate(id: string, name?: string): Promise<SavedProject | undefined>;
  /** Removes a project and everything kept with it. */
  remove(id: string): Promise<void>;
  /** Reactive: the project opened last, which a playground opens again. */
  last(): string | undefined;
  setLast(id: string | undefined): void;
  /**
   * What else is kept with a project, under its own keys: a run log, a
   * chain's state. Removing the project removes it too.
   */
  data(id: string): KeyValueStore;
}

const INDEX = "index";

function countFiles(tree: VirtualFsTree): number {
  let count = 0;
  for (const value of Object.values(tree)) {
    count += typeof value === "string" || value instanceof Uint8Array ? 1 : countFiles(value);
  }
  return count;
}

function newId(): string {
  return globalThis.crypto.randomUUID();
}

/**
 * The projects of one playground, kept in IndexedDB under `namespace`: each
 * one's whole tree, binary files as bytes, and whatever else the app keeps
 * with it through `data(id)`. The project opened last is remembered, so the
 * playground opens it again.
 *
 * ```ts
 * const projects = projectStore("pact-playground");
 * const saved = await projects.save({ id, name: "token", files: fs.tree() });
 * await projects.data(saved.id).set("chain", state);
 * ```
 */
export function projectStore(namespace: string, options: ProjectStoreOptions = {}): ProjectStore {
  const store = options.store ?? indexedKeyValueStore(`arc-projects:${namespace}`);
  const [list, setList] = createSignal<readonly ProjectSummary[]>([]);
  const [last, setLast] = persisted<string | undefined>(
    `arc-projects:${namespace}:last`,
    undefined,
  );
  let queue: Promise<unknown> = Promise.resolve();

  /** One change at a time, so two saves never write the index over each other. */
  function serial<T>(work: () => Promise<T>): Promise<T> {
    const next = queue.then(work, work);
    queue = next.catch(() => undefined);
    return next;
  }

  function sorted(items: readonly ProjectSummary[]): ProjectSummary[] {
    return items.toSorted((a, b) => b.updated - a.updated);
  }

  async function index(): Promise<ProjectSummary[]> {
    return (await store.get<ProjectSummary[]>(INDEX)) ?? [];
  }

  async function write(items: readonly ProjectSummary[]): Promise<void> {
    const next = sorted(items);
    await store.set(INDEX, next);
    setList(next);
  }

  function summary(project: SavedProject): ProjectSummary {
    return {
      id: project.id,
      name: project.name,
      ...(project.template === undefined ? {} : { template: project.template }),
      updated: project.updated,
      files: countFiles(project.files),
    };
  }

  async function put(project: SavedProject): Promise<SavedProject> {
    await store.set(`project/${project.id}`, project);
    await write([...(await index()).filter((one) => one.id !== project.id), summary(project)]);
    return project;
  }

  function data(id: string): KeyValueStore {
    const prefix = `data/${id}/`;
    const keysKey = `${prefix}keys`;
    return {
      get: (key) => store.get(prefix + key),
      set: (key, value) =>
        serial(async () => {
          const keys = (await store.get<string[]>(keysKey)) ?? [];
          if (!keys.includes(key)) await store.set(keysKey, [...keys, key]);
          await store.set(prefix + key, value);
        }),
      delete: (key) =>
        serial(async () => {
          const keys = (await store.get<string[]>(keysKey)) ?? [];
          await store.set(
            keysKey,
            keys.filter((one) => one !== key),
          );
          await store.delete(prefix + key);
        }),
    };
  }

  function refresh(): Promise<readonly ProjectSummary[]> {
    return serial(async () => {
      const items = sorted(await index());
      setList(items);
      return items;
    });
  }
  void refresh();

  return {
    list,
    refresh,
    load: (id) => store.get<SavedProject>(`project/${id}`),
    save: (project) => serial(() => put({ ...project, updated: Date.now() })),
    rename: (id, name) =>
      serial(async () => {
        const project = await store.get<SavedProject>(`project/${id}`);
        if (project !== undefined) await put({ ...project, name, updated: Date.now() });
      }),
    duplicate: (id, name) =>
      serial(async () => {
        const project = await store.get<SavedProject>(`project/${id}`);
        if (project === undefined) return undefined;
        return put({
          ...project,
          id: newId(),
          name: name ?? `${project.name} copy`,
          updated: Date.now(),
        });
      }),
    remove: (id) =>
      serial(async () => {
        const prefix = `data/${id}/`;
        for (const key of (await store.get<string[]>(`${prefix}keys`)) ?? []) {
          await store.delete(prefix + key);
        }
        await store.delete(`${prefix}keys`);
        await store.delete(`project/${id}`);
        await write((await index()).filter((one) => one.id !== id));
        if (untrack(last) === id) setLast(undefined);
      }),
    last,
    setLast: (id) => setLast(id),
    data,
  };
}

/** A fresh project id. */
export function projectId(): string {
  return newId();
}

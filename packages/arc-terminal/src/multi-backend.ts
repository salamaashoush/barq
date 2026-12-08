import { ansi } from "./ansi.ts";
import type { TerminalBackend, TerminalDimensions, TerminalIO } from "./types.ts";

/** Unified execution tiers supported by a switchable `<Terminal />` backend. */
export type ExecutionTier = "virtual" | "unkernel" | "remote";

/** Either a reusable `TerminalBackend` instance or a lazy factory invoked on each activation. */
export type TierBackendEntry = TerminalBackend | (() => TerminalBackend);

/** Partial mapping from execution tier to its backing `TerminalBackend` or factory. */
export type TierBackendMap = Partial<Record<ExecutionTier, TierBackendEntry>>;

export interface SwitchableBackendOptions {
  /** Map of execution tiers to `TerminalBackend` instances or lazy factories. */
  readonly backends: TierBackendMap;
  /** Initial tier activated when `start(io)` runs. Defaults to the first configured tier. */
  readonly initialTier?: ExecutionTier;
  /** Clear the terminal screen before activating a newly selected tier. @default true */
  readonly clearOnSwitch?: boolean;
  /** Print an ANSI banner line announcing the tier switch. @default true */
  readonly announceSwitch?: boolean;
  /** Custom ANSI banner formatter used on tier switches. */
  readonly formatBanner?: (tier: ExecutionTier, backend: TerminalBackend) => string;
  /** Display name for the wrapper backend. @default "switchable" */
  readonly name?: string;
  /** Callback fired whenever the active execution tier changes. */
  readonly onTierChange?: (next: ExecutionTier, prev: ExecutionTier | null) => void;
}

export interface SwitchableTerminalBackend extends TerminalBackend {
  /** Returns the currently active execution tier. */
  tier(): ExecutionTier;
  /** Switches live to another configured execution tier without unmounting `<Terminal />`. */
  setTier(next: ExecutionTier): Promise<void>;
  /** Lists all configured execution tiers in canonical order (`virtual`, `unkernel`, `remote`). */
  availableTiers(): readonly ExecutionTier[];
}

interface ScopedTerminalIO {
  readonly io: TerminalIO;
  teardown(): void;
}

const TIER_ORDER: readonly ExecutionTier[] = ["virtual", "unkernel", "remote"];

const TIER_LABELS: Readonly<Record<ExecutionTier, string>> = {
  virtual: "Tier 0 · Virtual Shell",
  unkernel: "Tier 1 · Unkernel Linux VM",
  remote: "Tier 2 · Remote PTY",
};

function defaultBanner(tier: ExecutionTier, backend: TerminalBackend): string {
  const label = TIER_LABELS[tier];
  return `${ansi.dim("───")} ${ansi.cyan(ansi.bold(`[${label}]`))} ${ansi.dim(`(${backend.name})`)}`;
}

function resolveBackendEntry(entry: TierBackendEntry): TerminalBackend {
  return typeof entry === "function" ? entry() : entry;
}

function createScopedIO(root: TerminalIO, isActive: () => boolean): ScopedTerminalIO {
  const unsubs: Array<() => void> = [];

  function track(unsub: () => void): () => void {
    unsubs.push(unsub);
    let removed = false;
    return () => {
      if (removed) return;
      removed = true;
      unsub();
    };
  }

  const io: TerminalIO = {
    write(data) {
      if (isActive()) root.write(data);
    },
    writeln(line) {
      if (isActive()) root.writeln(line);
    },
    clear() {
      if (isActive()) root.clear();
    },
    onData(listener) {
      return track(
        root.onData((data) => {
          if (isActive()) listener(data);
        }),
      );
    },
    ...(root.onBinary
      ? {
          onBinary(listener: (data: Uint8Array) => void) {
            return track(
              root.onBinary!((data) => {
                if (isActive()) listener(data);
              }),
            );
          },
        }
      : {}),
    onResize(listener) {
      return track(
        root.onResize((dims) => {
          if (isActive()) listener(dims);
        }),
      );
    },
    getDimensions(): TerminalDimensions {
      return root.getDimensions();
    },
  };

  return {
    io,
    teardown() {
      while (unsubs.length > 0) {
        const unsub = unsubs.pop();
        unsub?.();
      }
    },
  };
}

/**
 * Wraps up to three execution tiers (`virtual`, `unkernel`, `remote`) behind a single
 * `TerminalBackend` so a `<Terminal />` can switch live between tiers without unmounting.
 */
export function createSwitchableBackend(
  options: SwitchableBackendOptions,
): SwitchableTerminalBackend {
  const configuredTiers: ExecutionTier[] = TIER_ORDER.filter(
    (tier) => options.backends[tier] !== undefined,
  );
  if (configuredTiers.length === 0) {
    throw new Error("createSwitchableBackend requires at least one configured tier backend.");
  }

  const initialTier = options.initialTier ?? configuredTiers[0]!;
  if (options.backends[initialTier] === undefined) {
    throw new Error(`Initial execution tier "${initialTier}" is not configured in backends.`);
  }

  const clearOnSwitch = options.clearOnSwitch ?? true;
  const announceSwitch = options.announceSwitch ?? true;
  const formatBanner = options.formatBanner ?? defaultBanner;

  let currentTier: ExecutionTier = initialTier;
  let rootIO: TerminalIO | undefined;
  let activeBackend: TerminalBackend | undefined;
  let activeScope: ScopedTerminalIO | undefined;
  let switchSeq = 0;
  let disposed = false;

  function teardownActive(): void {
    activeScope?.teardown();
    activeScope = undefined;
    const prev = activeBackend;
    activeBackend = undefined;
    prev?.dispose?.();
  }

  async function activateTier(nextTier: ExecutionTier, isSwitch: boolean): Promise<void> {
    const entry = options.backends[nextTier];
    if (!entry) {
      throw new Error(`Execution tier "${nextTier}" is not configured in backends.`);
    }
    if (disposed || !rootIO) return;

    const mySeq = ++switchSeq;
    const prevTier = activeBackend ? currentTier : null;

    teardownActive();

    const backend = resolveBackendEntry(entry);
    currentTier = nextTier;
    activeBackend = backend;

    if (isSwitch) {
      if (clearOnSwitch) rootIO.clear();
      if (announceSwitch) rootIO.writeln(formatBanner(nextTier, backend));
    }

    const scope = createScopedIO(rootIO, () => !disposed && mySeq === switchSeq);
    activeScope = scope;

    if (prevTier !== nextTier) {
      options.onTierChange?.(nextTier, prevTier);
    }

    await backend.start(scope.io);
  }

  return {
    name: options.name ?? "switchable",
    tier() {
      return currentTier;
    },
    availableTiers() {
      return [...configuredTiers];
    },
    async start(io: TerminalIO) {
      disposed = false;
      rootIO = io;
      await activateTier(currentTier, false);
    },
    async setTier(next: ExecutionTier) {
      if (options.backends[next] === undefined) {
        throw new Error(`Execution tier "${next}" is not configured in backends.`);
      }
      if (disposed) {
        throw new Error("Cannot switch execution tier after backend has been disposed.");
      }
      if (next === currentTier && activeBackend) return;

      if (!rootIO) {
        const prev = currentTier;
        currentTier = next;
        if (prev !== next) {
          options.onTierChange?.(next, prev);
        }
        return;
      }

      await activateTier(next, true);
    },
    resize(cols: number, rows: number) {
      if (!disposed) {
        activeBackend?.resize?.(cols, rows);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      switchSeq++;
      teardownActive();
      rootIO = undefined;
    },
  };
}

import {
  type Child,
  For,
  createContext,
  createSignal,
  getOwner,
  install,
  useContext,
} from "@barqjs/core";

import type { ToasterProps } from "../ui/sonner.tsx";

/** What a page draws once near its root for a call made from anywhere: the toast stack, `confirm()`'s dialog. */
export type Host = () => Child;

// The plain list is what `mountHost` reads, since a write to a signal is not
// read back until the scheduler flushes; the signal is what `Hosts` draws.
let mounted: readonly Host[] = [];
const [hosts, setHosts] = createSignal<readonly Host[]>([]);

/**
 * Draws `host` in every `<Hosts />` on the page from now on. The call that
 * first needs it mounts it, so a page that never makes that call never
 * carries its code.
 */
export function mountHost(host: Host): void {
  if (mounted.includes(host)) return;
  mounted = [...mounted, host];
  setHosts(mounted);
}

/** Where the hosts `mountHost` asked for are drawn, inside the app's providers. */
export function Hosts() {
  return <For each={hosts()}>{(host: Host) => host()}</For>;
}

/** The toast stack's settings where a provider mounts it, or `false` for none. */
export type ToasterDefaults = ToasterProps | false;

const ToasterDefaultsContext = createContext<ToasterDefaults>({}, "ToasterDefaults");

/** Settles how the toast stack mounted below the calling component looks, or that there is none. */
export function provideToasterDefaults(defaults: () => ToasterDefaults): void {
  const owner = getOwner();
  if (owner !== null) install(owner, ToasterDefaultsContext, defaults);
}

export function useToasterDefaults(): () => ToasterDefaults {
  return useContext(ToasterDefaultsContext);
}

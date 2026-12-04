import {
  type Child,
  For,
  createContext,
  createSignal,
  getOwner,
  install,
  onCleanup,
  useContext,
} from "@barqjs/core";
import { isServer } from "@barqjs/web";

import type { ToasterProps } from "../ui/sonner.tsx";

/** What a page draws once near its root for a call made from anywhere: the toast stack, `confirm()`'s dialog. */
export type Host = () => Child;

// The plain list is what `mountHost` reads, since a write to a signal is not
// read back until the scheduler flushes; the signal is what `Hosts` draws.
let mounted: readonly Host[] = [];
const [hosts, setHosts] = createSignal<readonly Host[]>([]);

// Every provider renders a `<Hosts />`, and a page can hold more than one: a
// widget that brings its own provider, an app inside another. The hosts draw
// page-wide state (one toast queue, one `confirm()`), so a second copy would
// ask every question twice, and a modal copy would lock the page around the
// first. `ownedWrite`: a `<Hosts />` claims the drawing from its own body.
const places: symbol[] = [];
const [drawing, setDrawing] = createSignal<symbol | undefined>(undefined, { ownedWrite: true });

/**
 * Draws `host` in the page's `<Hosts />` from now on. The call that first
 * needs it mounts it, so a page that never makes that call never carries its
 * code.
 */
export function mountHost(host: Host): void {
  if (mounted.includes(host)) return;
  mounted = [...mounted, host];
  setHosts(mounted);
}

/**
 * Where the hosts `mountHost` asked for are drawn, inside the app's providers.
 * Of several on a page, the first one mounted draws them, and the next takes
 * over when it is removed.
 */
export function Hosts() {
  if (isServer) return <For each={hosts()}>{(host: Host) => host()}</For>;
  const place = Symbol("Hosts");
  places.push(place);
  if (places.length === 1) setDrawing(place);
  onCleanup(() => {
    places.splice(places.indexOf(place), 1);
    setDrawing(places[0]);
  });
  return <For each={drawing() === place ? hosts() : []}>{(host: Host) => host()}</For>;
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

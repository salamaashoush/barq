import { type Child, type JSXElement, createEffect, createSignal, onCleanup } from "@barqjs/core";
import { enableShadowDOM } from "@barqjs/aria";
import { withPortalTarget } from "@barqjs/aria/overlays";
import { mirrorDocumentStyles } from "@barqjs/css";
import { neutralTheme } from "@barqjs/ui/theme";
import { render } from "@barqjs/web";

import { type ArcThemeSelection, arcThemeCss } from "../theme/index.ts";
import { ArcProvider } from "./provider.tsx";

/** Light or dark, or whichever the page around the island shows. */
export type IslandScheme = "host" | "light" | "dark";

export interface IslandOptions<P> {
  /**
   * The island's compiled stylesheet, for a page with none of barq's styles:
   * a React or plain page. Left out, the document's own styles are mirrored
   * into the island, which is what a barq page wants.
   */
  styles?: string;
  /** The island's theme, from its props. @default neutral */
  theme?: (props: P) => ArcThemeSelection | undefined;
  /** @default "host" */
  scheme?: (props: P) => IslandScheme | undefined;
  /**
   * Parts a host page styles with `::part(name)`, each the elements a
   * selector finds inside the island, added to `ISLAND_PARTS`.
   */
  parts?: Readonly<Record<string, string>>;
}

/**
 * The parts every island names: `dialog` (a `ResponsiveOverlay`), its
 * `footer`, and a `ContextPicker`'s `trigger` and `popover`.
 */
export const ISLAND_PARTS: Readonly<Record<string, string>> = {
  dialog: '[data-slot="responsive-overlay"]',
  footer:
    '[data-slot="responsive-overlay"] :is([data-slot="dialog-footer"], [data-slot="drawer-footer"], [data-slot="responsive-overlay-footer"])',
  trigger: '[data-slot="context-picker"]',
  popover: '[data-slot="context-picker-content"]',
};

/** Unmounts the island; `update` changes its props without closing what it has open. */
export type IslandHandle<P> = (() => void) & {
  update: (next: Partial<P>) => void;
};

const SHELL = "arc-island";

function tokens(value: string | null): string[] {
  return value === null ? [] : value.split(/[\s,]+/).filter((one) => one !== "");
}

/**
 * Names the island's parts as they come and go. A shadow tree's `part` is
 * the only thing `::part()` reaches, and the components draw by `data-slot`;
 * an island inside another shadow root exports its names a level up, so the
 * page's `::part()` on the outer host reaches them too.
 */
function nameParts(
  host: HTMLElement,
  root: ShadowRoot,
  parts: Readonly<Record<string, string>>,
): () => void {
  const named = Object.entries(parts);
  function mark(): void {
    for (const [name, selector] of named) {
      for (const element of root.querySelectorAll(selector)) {
        const now = tokens(element.getAttribute("part"));
        if (!now.includes(name)) element.setAttribute("part", [...now, name].join(" "));
      }
    }
  }
  if (host.getRootNode() instanceof ShadowRoot) {
    const exported = tokens(host.getAttribute("exportparts"));
    const missing = named.map(([name]) => name).filter((name) => !exported.includes(name));
    if (missing.length > 0) host.setAttribute("exportparts", [...exported, ...missing].join(", "));
  }
  mark();
  const observer = new MutationObserver(mark);
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-slot"],
  });
  return () => observer.disconnect();
}

// `:root` matches nothing inside a shadow root, so the tokens a stylesheet
// declares there are declared on the island's host instead.
function hosted(styles: string): string {
  return styles.replace(/:root(?![\w-])/g, ":host");
}

const PROPERTY = /@property\s+(--[\w-]+)\s*\{[^}]*\}/g;
const registered = new WeakMap<Document, Set<string>>();

/**
 * Registers the stylesheet's `@property` rules with the document. A browser
 * reads `@property` only from the document's own sheets, never a shadow
 * root's, and the components lean on the initial values declared there: a
 * border's style, a ring's width. Without them an island on a page with none
 * of barq's styles draws no borders. Each is a `--ui-` name of barq's own, so
 * registering it for the page changes nothing the page reads.
 */
function registerProperties(doc: Document, styles: string): void {
  const known = registered.get(doc) ?? new Set<string>();
  registered.set(doc, known);
  const fresh: string[] = [];
  for (const rule of styles.matchAll(PROPERTY)) {
    const name = rule[1];
    if (name === undefined || known.has(name)) continue;
    known.add(name);
    fresh.push(rule[0]);
  }
  if (fresh.length === 0) return;
  const sheet = doc.createElement("style");
  sheet.dataset.arcIsland = "properties";
  sheet.textContent = fresh.join("\n");
  doc.head.append(sheet);
}

function hostIsDark(doc: Document): boolean {
  const root = doc.documentElement;
  const named = `${root.className} ${root.dataset.theme ?? ""} ${root.style.colorScheme}`;
  if (/(^|\s)dark(\s|$)/.test(named)) return true;
  if (/(^|\s)light(\s|$)/.test(named)) return false;
  return doc.defaultView?.matchMedia("(prefers-color-scheme: dark)").matches ?? false;
}

/** The host page's scheme as it changes: its `<html>` class, `data-theme` or `color-scheme`, else the system's. */
function followHost(doc: Document): () => boolean {
  const [dark, setDark] = createSignal(hostIsDark(doc));
  function read(): void {
    setDark(hostIsDark(doc));
  }
  const observer = new MutationObserver(read);
  observer.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme", "style"],
  });
  const media = doc.defaultView?.matchMedia("(prefers-color-scheme: dark)");
  media?.addEventListener("change", read);
  onCleanup(() => {
    observer.disconnect();
    media?.removeEventListener("change", read);
  });
  return dark;
}

/**
 * Mounts arc inside a shadow root, so a widget works on a React, Vue or plain
 * page without its styles reaching the page or the page's reaching it: a
 * wallet's connect dialog, a support chat. `container` is the host element,
 * or a new one at the end of `<body>`.
 *
 * ```ts
 * const island = mountIsland(slot, { open: false }, (props) => <Connect open={props().open} />, {
 *   styles: compiledCss,
 * });
 * island.update({ open: true });
 * ```
 *
 * The island has its own `ArcProvider`: its theme, written for its shadow
 * root alone, and its dialogs, menus and toasts drawn inside it. Its scheme
 * follows the page's `<html>` (a `dark` or `light` class, `data-theme`, or
 * `color-scheme`) and the system's, unless `scheme` names one. Its parts
 * (`ISLAND_PARTS` and `parts`) carry `part` names, so the page styles them
 * as `#slot::part(dialog)`.
 */
export function mountIsland<P extends object>(
  container: HTMLElement | undefined,
  props: P,
  view: (props: () => P) => Child,
  options: IslandOptions<P> = {},
): IslandHandle<P> {
  const created = container === undefined;
  const host = container ?? document.createElement("div");
  const doc = host.ownerDocument;
  if (created) doc.body.append(host);

  enableShadowDOM();
  const root = host.shadowRoot ?? host.attachShadow({ mode: "open" });

  const own: Element[] = [];
  let stopMirror: (() => void) | undefined;
  if (options.styles !== undefined) {
    const sheet = doc.createElement("style");
    sheet.textContent = hosted(options.styles);
    registerProperties(doc, options.styles);
    own.push(sheet);
    root.append(sheet);
  } else {
    stopMirror = mirrorDocumentStyles(root);
  }
  const themeSheet = doc.createElement("style");
  const shell = doc.createElement("div");
  shell.className = SHELL;
  const content = doc.createElement("div");
  const overlays = doc.createElement("div");
  shell.append(content, overlays);
  own.push(themeSheet, shell);
  root.append(themeSheet, shell);
  themeSheet.textContent = `.${SHELL}, .${SHELL} > div { display: contents; }\n.${SHELL} { font-family: var(--font-sans); color: var(--foreground); -webkit-font-smoothing: antialiased; }`;

  // Boxed: `createSignal` takes a function for a computed value, and the props may be one.
  const [held, setHeld] = createSignal({ props });
  function read(): P {
    return held().props;
  }

  const stopParts = nameParts(host, root, { ...ISLAND_PARTS, ...options.parts });

  const dispose = render(() => {
    const hostDark = followHost(doc);
    const base = themeSheet.textContent ?? "";
    createEffect(
      () => options.theme?.(read()),
      (theme) => {
        themeSheet.textContent = `${base}\n${arcThemeCss({
          ...(theme ?? { base: neutralTheme }),
          scope: `.${SHELL}`,
          dark: ".dark",
        })}`;
      },
    );
    createEffect(
      () => {
        const scheme = options.scheme?.(read()) ?? "host";
        return scheme === "host" ? hostDark() : scheme === "dark";
      },
      (dark) => {
        shell.classList.toggle("dark", dark);
      },
    );
    return withPortalTarget(
      () => overlays,
      () => <ArcProvider colorScheme={false}>{view(read)}</ArcProvider>,
    ) as JSXElement;
  }, content);

  const handle = (() => {
    stopParts();
    dispose();
    stopMirror?.();
    for (const element of own) element.remove();
    if (created) host.remove();
  }) as IslandHandle<P>;
  handle.update = (next) => {
    setHeld((previous) => ({ props: { ...previous.props, ...next } }));
  };
  return handle;
}

/**
 * Registers a custom element that mounts an island, for a page of any
 * framework: `<my-widget>` with its props set through its `props` property.
 * Setting `props` again updates the island; `undefined` unmounts it.
 */
export function defineIsland<P extends object>(
  tag: string,
  view: (props: () => P) => Child,
  options: IslandOptions<P> = {},
): void {
  if (typeof customElements === "undefined" || customElements.get(tag) !== undefined) return;
  class IslandElement extends HTMLElement {
    #props: P | undefined;
    #island: IslandHandle<P> | undefined;

    get props(): P | undefined {
      return this.#props;
    }

    set props(value: P | undefined) {
      this.#props = value;
      if (value === undefined) {
        this.#island?.();
        this.#island = undefined;
      } else if (this.#island !== undefined) {
        this.#island.update(value);
      } else if (this.isConnected) {
        this.#island = mountIsland(this, value, view, options);
      }
    }

    connectedCallback(): void {
      if (this.#island === undefined && this.#props !== undefined) {
        this.#island = mountIsland(this, this.#props, view, options);
      }
    }

    disconnectedCallback(): void {
      this.#island?.();
      this.#island = undefined;
    }
  }
  customElements.define(tag, IslandElement);
}

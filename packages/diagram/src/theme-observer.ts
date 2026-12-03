import { createRenderEffect, createSignal, onCleanup, untrack } from "@barqjs/core";
import { useColorScheme } from "@barqjs/primitives/color-scheme";
import { isServer } from "@barqjs/web";
import { THEME } from "@excalidraw/common";
import type { Theme } from "@excalidraw/element/types";

function schemeTheme(): () => Theme | undefined {
  try {
    const scheme = useColorScheme();
    return () => scheme.resolved();
  } catch {
    return () => undefined;
  }
}

/** Reads the document root's theme from `.dark`/`.light` class or `data-theme`. */
export function readDocumentTheme(doc: Document | undefined): Theme | undefined {
  const root = doc?.documentElement;
  if (!root) return undefined;
  if (root.classList.contains("dark") || root.getAttribute("data-theme") === THEME.DARK) {
    return THEME.DARK;
  }
  if (root.classList.contains("light") || root.getAttribute("data-theme") === THEME.LIGHT) {
    return THEME.LIGHT;
  }
  return undefined;
}

/**
 * Resolves the ambient theme when `props.theme` is omitted by combining
 * `useColorScheme()` with a live `MutationObserver` on `<html class>` and
 * `<html data-theme>`.
 */
export function useHostTheme(ownerDocument?: Document): () => Theme {
  const fromScheme = schemeTheme();
  if (isServer) {
    return () => fromScheme() ?? THEME.LIGHT;
  }
  const doc = ownerDocument ?? (typeof document !== "undefined" ? document : undefined);
  const root = doc?.documentElement;
  const initialScheme = untrack(fromScheme);
  const initialRoot = readDocumentTheme(doc);
  const initial: Theme =
    initialRoot === THEME.DARK || initialScheme === THEME.DARK
      ? THEME.DARK
      : (initialScheme ?? initialRoot ?? THEME.LIGHT);
  const [resolved, setResolved] = createSignal<Theme>(initial);

  let initialized = false;
  createRenderEffect(fromScheme, (next) => {
    if (!initialized) {
      initialized = true;
      return;
    }
    if (next !== undefined) {
      setResolved(next);
    } else {
      setResolved(readDocumentTheme(doc) ?? THEME.LIGHT);
    }
  });

  if (root && typeof MutationObserver !== "undefined") {
    const observer = new MutationObserver(() => {
      setResolved(readDocumentTheme(doc) ?? THEME.LIGHT);
    });
    observer.observe(root, { attributes: true, attributeFilter: ["class", "data-theme"] });
    onCleanup(() => observer.disconnect());
  }

  return resolved;
}

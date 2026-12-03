import { onSheetAdopted } from "./sheet.ts";

const COPIED = 'style, link[rel="stylesheet"]';

/**
 * Styles `root` as the document is styled: the document's adopted sheets
 * shared with it (one object, so an update to either reaches both), and each
 * `<style>` and stylesheet `<link>` of the head copied in, in order, and kept
 * current as the head changes. A widget mounted in a shadow root keeps the
 * page's classes and tokens without the page's styles reaching into it from
 * outside. Returns what stops the mirroring and removes the copies.
 *
 * ```ts
 * const root = host.attachShadow({ mode: "open" });
 * const stop = mirrorDocumentStyles(root);
 * ```
 */
export function mirrorDocumentStyles(root: ShadowRoot): () => void {
  const copies = new Map<Element, Element>();
  function sync(): void {
    const sources = [...document.head.querySelectorAll(COPIED)];
    for (const [source, copy] of copies) {
      if (!sources.includes(source)) {
        copy.remove();
        copies.delete(source);
      }
    }
    let after: Element | null = null;
    for (const source of sources) {
      let copy = copies.get(source);
      if (copy === undefined) {
        copy = source.cloneNode(true) as Element;
        copies.set(source, copy);
      } else if (copy.textContent !== source.textContent) {
        copy.textContent = source.textContent;
      }
      // Copies stay in the head's order, first in the root, before its content.
      if (after === null) {
        if (root.firstChild !== copy) root.insertBefore(copy, root.firstChild);
      } else if (after.nextSibling !== copy) {
        after.after(copy);
      }
      after = copy;
    }
    if ("adoptedStyleSheets" in document && Array.isArray(document.adoptedStyleSheets)) {
      root.adoptedStyleSheets = [...document.adoptedStyleSheets];
    }
  }
  sync();
  const observer = new MutationObserver(sync);
  observer.observe(document.head, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
  });
  const stopAdoptions = onSheetAdopted(sync);
  return () => {
    observer.disconnect();
    stopAdoptions();
    for (const copy of copies.values()) copy.remove();
    copies.clear();
    root.adoptedStyleSheets = [];
  };
}

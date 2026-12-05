/**
 * The measurement behind the design bar: what a screen uses, read from the
 * computed styles of everything visible under `root`. At 1440x900 vscode.dev
 * draws about four text sizes, two corners and three control heights; this
 * counts the same three on a page so a test can hold it to that.
 */

export interface Census {
  /** Distinct text sizes in pixels, of elements that hold text of their own. */
  fontSizes: number[];
  /** Distinct corners in pixels on boxes with a fill, an edge or a role, pills left out. */
  radii: number[];
  /** Distinct heights in pixels of buttons, fields and selects outside rows and the activity bar. */
  controlHeights: number[];
  /** Where each value was seen first, for a failure to name. */
  seen: Record<string, string>;
}

/** The most a playground screen may use of each, as vscode.dev does. */
export const BUDGET = { fontSizes: 4, radii: 2, controlHeights: 3 } as const;

/**
 * Runs in the page, serialised as its text, so it declares no function of
 * its own: the runner's bundler names each one through a helper the page
 * does not have.
 */
export function census(rootSelector: string): Census {
  const CONTROL =
    "button, input:not([type=hidden]), select, textarea, [role=button], [role=combobox]";
  const ROWS =
    "[role=tree], [role=grid], [role=listbox], [role=treegrid], [data-slot=activity-bar]";
  const root = document.querySelector(rootSelector);
  if (root === null) throw new Error(`nothing matches ${rootSelector}`);
  const fonts = new Set<number>();
  const radii = new Set<number>();
  const controls = new Set<number>();
  const seen: Record<string, string> = {};
  for (const element of root.querySelectorAll("*")) {
    if (element.closest("iframe, [aria-hidden=true], .monaco-editor .view-lines") !== null)
      continue;
    const box = element.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;
    if (box.bottom <= 0 || box.right <= 0 || box.top >= innerHeight || box.left >= innerWidth) {
      continue;
    }
    const style = getComputedStyle(element);
    if (style.visibility === "hidden" || Number(style.opacity) === 0) continue;
    const name = element.getAttribute("data-slot") ?? element.tagName.toLowerCase();
    const text = [...element.childNodes].some(
      (child) => child.nodeType === Node.TEXT_NODE && (child.textContent ?? "").trim() !== "",
    );
    if (text) {
      const size = Number.parseFloat(style.fontSize);
      fonts.add(size);
      seen[`font ${String(size)}`] ??= name;
    }
    const isControl = element.matches(CONTROL);
    const boxed =
      style.backgroundColor !== "rgba(0, 0, 0, 0)" ||
      Number.parseFloat(style.borderTopWidth) > 0 ||
      isControl;
    const radius = Number.parseFloat(style.borderTopLeftRadius);
    if (boxed && radius > 0 && radius < box.height / 2 && box.width > 8) {
      radii.add(radius);
      seen[`radius ${String(radius)}`] ??= name;
    }
    if (isControl && element.closest(ROWS) === null) {
      const tall = Math.round(box.height);
      controls.add(tall);
      seen[`control ${String(tall)}`] ??= name;
    }
  }
  return {
    fontSizes: [...fonts].toSorted((a, b) => a - b),
    radii: [...radii].toSorted((a, b) => a - b),
    controlHeights: [...controls].toSorted((a, b) => a - b),
    seen,
  };
}

/** The colours a boot skeleton paints with, by the token they are read from. */
const BOOT_COLOURS = ["background", "sunken", "border", "primary"] as const;

type BootColour = (typeof BOOT_COLOURS)[number];

/**
 * A workbench as the reader last left it: what `@barqjs/vite`'s workbench
 * boot draws before the page's code has loaded, the way vscode.dev draws its
 * parts from the last visit. Sizes in pixels, 0 for a part folded away.
 */
export interface WorkbenchBootRecord {
  bar: number;
  activity: number;
  side: number;
  tabs: number;
  panel: number;
  aside: number;
  status: number;
  views: number;
  /** The colours under each scheme the reader has been seen in. */
  colours: Partial<Record<"light" | "dark", Record<BootColour, string>>>;
}

/** Where a workbench with `storageKey` keeps its record, which `@barqjs/vite`'s boot reads. */
function bootKey(storageKey: string): string {
  return `arc-workbench:${storageKey}:boot`;
}

function size(root: HTMLElement, selector: string, axis: "width" | "height"): number {
  const element = root.querySelector<HTMLElement>(selector);
  if (element === null || element.closest("[inert]") !== null) return 0;
  return Math.round(element.getBoundingClientRect()[axis]);
}

function stored(key: string): WorkbenchBootRecord | undefined {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? undefined : (JSON.parse(raw) as WorkbenchBootRecord);
  } catch {
    return undefined;
  }
}

/** Measures the workbench under `root` and keeps the record for the next visit. */
export function saveBootRecord(storageKey: string, root: HTMLElement): void {
  // A workbench already torn down, or not laid out, measures nothing, and
  // a record of zeros would draw the next visit's parts folded away.
  if (!root.isConnected || root.getBoundingClientRect().height === 0) return;
  const key = bootKey(storageKey);
  const style = getComputedStyle(root);
  const scheme = document.documentElement.classList.contains("dark") ? "dark" : "light";
  const colours = Object.fromEntries(
    BOOT_COLOURS.map((name) => [name, style.getPropertyValue(`--${name}`).trim()]),
  ) as Record<BootColour, string>;
  const record: WorkbenchBootRecord = {
    bar: size(root, '[data-slot="workbench-bar"]', "height"),
    activity: size(root, '[data-slot="workbench-frame"] > [role="toolbar"]', "width"),
    side: size(root, '[data-slot="workbench-side-bar"]', "width"),
    tabs: size(root, '[data-slot="workbench-editor"] [data-slot="responsive-tabs-bar"]', "height"),
    panel: size(root, '[data-slot="workbench-panel"]', "height"),
    aside: size(root, '[data-slot="workbench-aside"]', "width"),
    status: size(root, '[data-slot="workbench-status"]', "height"),
    views: root.querySelectorAll('[data-slot="workbench-view"]').length,
    colours: { ...stored(key)?.colours, [scheme]: colours },
  };
  try {
    localStorage.setItem(key, JSON.stringify(record));
  } catch {
    // A full or blocked storage only costs the next visit its skeleton.
  }
}

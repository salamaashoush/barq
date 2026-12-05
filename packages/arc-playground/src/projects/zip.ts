import { type VirtualFsTree, treeOfPaths } from "@barqjs/arc-workbench";
import { type Unzipped, type Zippable, unzipSync, zipSync } from "fflate";

const encoder = new TextEncoder();
const strict = new TextDecoder("utf-8", { fatal: true });

/** Folders and files an archive or a folder brings that no project wants. */
const LEFT_OUT = new Set(["__MACOSX", ".DS_Store", "node_modules", ".git", "Thumbs.db"]);

/** A file name a download can carry: `My token!` becomes `My-token`. */
export function fileNameOf(name: string): string {
  return name.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "project";
}

function zippable(tree: VirtualFsTree): Zippable {
  const out: Zippable = {};
  for (const [name, value] of Object.entries(tree)) {
    out[name] =
      typeof value === "string"
        ? encoder.encode(value)
        : value instanceof Uint8Array
          ? value
          : zippable(value);
  }
  return out;
}

/**
 * A project as a ZIP archive, its files under a folder named for it, binary
 * files as they are: what `readProjectZip` reads back to the same tree.
 */
export function projectZip(name: string, files: VirtualFsTree): Uint8Array<ArrayBuffer> {
  return zipSync({ [fileNameOf(name)]: zippable(files) }, { level: 6 });
}

/** A file's bytes as text when they are UTF-8 with no NUL, as bytes otherwise. */
function content(bytes: Uint8Array): string | Uint8Array {
  if (bytes.includes(0)) return bytes;
  try {
    return strict.decode(bytes);
  } catch {
    return bytes;
  }
}

/** The tree inside the one folder everything is in, as an archive of a folder holds it. */
function unwrapped(tree: VirtualFsTree): VirtualFsTree {
  const names = Object.keys(tree);
  const only = names.length === 1 ? tree[names[0] as string] : undefined;
  return only !== undefined && typeof only !== "string" && !(only instanceof Uint8Array)
    ? only
    : tree;
}

function treeOf(entries: Iterable<[string, Uint8Array]>): VirtualFsTree {
  const kept: [string, string | Uint8Array][] = [];
  for (const [path, bytes] of entries) {
    if (path.endsWith("/") || path.split("/").some((part) => LEFT_OUT.has(part))) continue;
    kept.push([path, content(bytes)]);
  }
  return unwrapped(treeOfPaths(kept));
}

/**
 * The files of a ZIP archive, text as text and everything else as bytes. An
 * archive of one folder gives that folder's contents; `__MACOSX`,
 * `node_modules` and `.git` are left out.
 */
export function readProjectZip(data: Uint8Array | ArrayBuffer): VirtualFsTree {
  const unzipped: Unzipped = unzipSync(data instanceof Uint8Array ? data : new Uint8Array(data));
  const tree = treeOf(Object.entries(unzipped));
  if (Object.keys(tree).length === 0) throw new Error("The archive holds no files.");
  return tree;
}

/**
 * Files chosen or dropped: a ZIP archive alone is read as one, a folder
 * (`webkitRelativePath`) keeps its layout, and loose files sit at the root.
 */
export async function readProjectFiles(list: FileList | readonly File[]): Promise<VirtualFsTree> {
  const files = Array.from(list);
  const first = files[0];
  if (files.length === 1 && first !== undefined && /\.zip$/i.test(first.name)) {
    return readProjectZip(await first.arrayBuffer());
  }
  const entries: [string, Uint8Array][] = [];
  for (const file of files) {
    const path = file.webkitRelativePath || file.name;
    entries.push([path, new Uint8Array(await file.arrayBuffer())]);
  }
  const tree = treeOf(entries);
  if (Object.keys(tree).length === 0) throw new Error("Nothing to import was chosen.");
  return tree;
}

/** Downloads a project as `<name>.zip`. */
export function downloadProject(name: string, files: VirtualFsTree): void {
  const url = URL.createObjectURL(new Blob([projectZip(name, files)], { type: "application/zip" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileNameOf(name)}.zip`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

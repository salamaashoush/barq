const BLOCK = 512;

/** Files a preview never loads, left out of an unpacked package to keep it small. */
const UNUSED =
  /(\.d\.[cm]?ts|\.map|\.md|\.markdown|\.flow)$|(^|\/)(LICEN[CS]E|CHANGELOG|HISTORY)[^/]*$/i;

/** Same filter when unpacking declaration files (`*.d.ts`, `*.d.mts`, `*.d.cts`). */
const UNUSED_KEEP_TYPES =
  /(\.map|\.md|\.markdown|\.flow)$|(^|\/)(LICEN[CS]E|CHANGELOG|HISTORY)[^/]*$/i;

export interface UnpackOptions {
  /** Keep `*.d.ts`, `*.d.mts`, and `*.d.cts` declaration files. @default false */
  includeTypes?: boolean;
}

function text(bytes: Uint8Array, start: number, length: number): string {
  let end = start;
  while (end < start + length && bytes[end] !== 0) end++;
  return new TextDecoder().decode(bytes.subarray(start, end));
}

function octal(bytes: Uint8Array, start: number, length: number): number {
  const field = text(bytes, start, length).trim();
  return field === "" ? 0 : Number.parseInt(field, 8);
}

/** The `path` record of a pax extended header, which carries names longer than ustar's. */
function paxPath(data: Uint8Array): string | undefined {
  const records = new TextDecoder().decode(data);
  let at = 0;
  while (at < records.length) {
    const space = records.indexOf(" ", at);
    if (space === -1) break;
    const length = Number.parseInt(records.slice(at, space), 10);
    if (!Number.isFinite(length) || length <= 0) break;
    const record = records.slice(space + 1, at + length - 1);
    const equals = record.indexOf("=");
    if (record.slice(0, equals) === "path") return record.slice(equals + 1);
    at += length;
  }
  return undefined;
}

/**
 * The files of a tar archive by path, with the archive's top folder (`package/`
 * in an npm tarball) taken off. Folders, links and files a preview never loads
 * are left out.
 */
export function untar(archive: Uint8Array, options?: UnpackOptions): Map<string, Uint8Array> {
  const skip = options?.includeTypes === true ? UNUSED_KEEP_TYPES : UNUSED;
  const files = new Map<string, Uint8Array>();
  let at = 0;
  let longName: string | undefined;
  while (at + BLOCK <= archive.length) {
    if (archive[at] === 0) break;
    const size = octal(archive, at + 124, 12);
    const kind = String.fromCharCode(archive[at + 156] ?? 0);
    const name = text(archive, at, 100);
    const prefix = text(archive, at + 345, 155);
    const data = archive.subarray(at + BLOCK, at + BLOCK + size);
    at += BLOCK + Math.ceil(size / BLOCK) * BLOCK;
    if (kind === "x") {
      longName = paxPath(data) ?? longName;
      continue;
    }
    if (kind === "L") {
      longName = text(data, 0, data.length);
      continue;
    }
    if (kind === "g") continue;
    const path = longName ?? (prefix === "" ? name : `${prefix}/${name}`);
    longName = undefined;
    if (kind !== "0" && kind !== "\0") continue;
    const slash = path.indexOf("/");
    const inner = slash === -1 ? path : path.slice(slash + 1);
    if (inner === "" || skip.test(inner)) continue;
    files.set(inner, data.slice());
  }
  return files;
}

/** A gzipped tarball's files, as `untar` gives them. */
export async function unpackTarball(
  tarball: Uint8Array,
  options?: UnpackOptions,
): Promise<Map<string, Uint8Array>> {
  const stream = new Blob([tarball.slice()]).stream().pipeThrough(new DecompressionStream("gzip"));
  return untar(new Uint8Array(await new Response(stream).arrayBuffer()), options);
}

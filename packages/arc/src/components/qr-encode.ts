// --- Pure ISO/IEC 18004 Byte-mode QR encoder (EC Level M, Versions 1..10) ---

interface QrVersionSpec {
  readonly version: number;
  readonly size: number;
  readonly dataCodewords: number;
  readonly ecPerBlock: number;
  readonly blocks1: number;
  readonly data1: number;
  readonly blocks2: number;
  readonly data2: number;
  readonly alignments: readonly number[];
}

// EC Level M specifications for QR Versions 1–10 (supports up to 213 UTF-8 bytes).
const QR_VERSIONS: readonly QrVersionSpec[] = [
  {
    version: 1,
    size: 21,
    dataCodewords: 16,
    ecPerBlock: 10,
    blocks1: 1,
    data1: 16,
    blocks2: 0,
    data2: 0,
    alignments: [],
  },
  {
    version: 2,
    size: 25,
    dataCodewords: 28,
    ecPerBlock: 16,
    blocks1: 1,
    data1: 28,
    blocks2: 0,
    data2: 0,
    alignments: [6, 18],
  },
  {
    version: 3,
    size: 29,
    dataCodewords: 44,
    ecPerBlock: 26,
    blocks1: 1,
    data1: 44,
    blocks2: 0,
    data2: 0,
    alignments: [6, 22],
  },
  {
    version: 4,
    size: 33,
    dataCodewords: 64,
    ecPerBlock: 18,
    blocks1: 2,
    data1: 32,
    blocks2: 0,
    data2: 0,
    alignments: [6, 26],
  },
  {
    version: 5,
    size: 37,
    dataCodewords: 86,
    ecPerBlock: 24,
    blocks1: 2,
    data1: 43,
    blocks2: 0,
    data2: 0,
    alignments: [6, 30],
  },
  {
    version: 6,
    size: 41,
    dataCodewords: 108,
    ecPerBlock: 16,
    blocks1: 4,
    data1: 27,
    blocks2: 0,
    data2: 0,
    alignments: [6, 34],
  },
  {
    version: 7,
    size: 45,
    dataCodewords: 124,
    ecPerBlock: 18,
    blocks1: 4,
    data1: 31,
    blocks2: 0,
    data2: 0,
    alignments: [6, 22, 38],
  },
  {
    version: 8,
    size: 49,
    dataCodewords: 154,
    ecPerBlock: 22,
    blocks1: 2,
    data1: 38,
    blocks2: 2,
    data2: 39,
    alignments: [6, 24, 42],
  },
  {
    version: 9,
    size: 53,
    dataCodewords: 182,
    ecPerBlock: 22,
    blocks1: 3,
    data1: 36,
    blocks2: 2,
    data2: 37,
    alignments: [6, 26, 46],
  },
  {
    version: 10,
    size: 57,
    dataCodewords: 216,
    ecPerBlock: 26,
    blocks1: 4,
    data1: 43,
    blocks2: 1,
    data2: 44,
    alignments: [6, 28, 50],
  },
  {
    version: 11,
    size: 61,
    dataCodewords: 254,
    ecPerBlock: 30,
    blocks1: 1,
    data1: 50,
    blocks2: 4,
    data2: 51,
    alignments: [6, 30, 54],
  },
  {
    version: 12,
    size: 65,
    dataCodewords: 290,
    ecPerBlock: 22,
    blocks1: 6,
    data1: 36,
    blocks2: 2,
    data2: 37,
    alignments: [6, 32, 58],
  },
  {
    version: 13,
    size: 69,
    dataCodewords: 334,
    ecPerBlock: 22,
    blocks1: 8,
    data1: 37,
    blocks2: 1,
    data2: 38,
    alignments: [6, 34, 62],
  },
  {
    version: 14,
    size: 73,
    dataCodewords: 365,
    ecPerBlock: 24,
    blocks1: 4,
    data1: 40,
    blocks2: 5,
    data2: 41,
    alignments: [6, 26, 46, 66],
  },
];

/** Maximum UTF-8 byte capacity encoded at EC Level M (QR Version 14). */
export const QR_MAX_BYTES = 362;

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if ((x & 0x100) !== 0) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255] ?? 0;
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[(GF_LOG[a] ?? 0) + (GF_LOG[b] ?? 0)] ?? 0;
}

function rsGenerator(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i] ?? 1;
    for (let j = 0; j < poly.length; j += 1) {
      const coeff = poly[j] ?? 0;
      next[j] = (next[j] ?? 0) ^ coeff;
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMul(coeff, factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGenerator(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = (data[i] ?? 0) ^ (rem[0] ?? 0);
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j += 1) {
        rem[j] = (rem[j] ?? 0) ^ gfMul(gen[j + 1] ?? 0, factor);
      }
    }
  }
  return rem;
}

function bchFormatBits(mask: number): number {
  // EC Level M = 00 in 2-bit format indicator
  const data = mask & 0x07;
  let rem = data << 10;
  for (let i = 4; i >= 0; i -= 1) {
    if ((rem & (1 << (i + 10))) !== 0) {
      rem ^= 0x537 << i;
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function bchVersionBits(version: number): number {
  let rem = version << 12;
  for (let i = 5; i >= 0; i -= 1) {
    if ((rem & (1 << (i + 12))) !== 0) {
      rem ^= 0x1f25 << i;
    }
  }
  return (version << 12) | rem;
}

function pushBits(bits: number[], value: number, count: number): void {
  for (let i = count - 1; i >= 0; i -= 1) {
    bits.push((value >>> i) & 1);
  }
}

function maskBit(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
  }
}

function penaltyScore(grid: Uint8Array, size: number): number {
  let score = 0;
  for (let r = 0; r < size; r += 1) {
    let runLen = 1;
    for (let c = 1; c < size; c += 1) {
      if (grid[r * size + c] === grid[r * size + c - 1]) {
        runLen += 1;
      } else {
        if (runLen >= 5) score += runLen - 2;
        runLen = 1;
      }
    }
    if (runLen >= 5) score += runLen - 2;
  }
  for (let c = 0; c < size; c += 1) {
    let runLen = 1;
    for (let r = 1; r < size; r += 1) {
      if (grid[r * size + c] === grid[(r - 1) * size + c]) {
        runLen += 1;
      } else {
        if (runLen >= 5) score += runLen - 2;
        runLen = 1;
      }
    }
    if (runLen >= 5) score += runLen - 2;
  }
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = grid[r * size + c];
      if (
        v === grid[r * size + c + 1] &&
        v === grid[(r + 1) * size + c] &&
        v === grid[(r + 1) * size + c + 1]
      ) {
        score += 3;
      }
    }
  }
  return score;
}

export interface QrMatrix {
  readonly size: number;
  readonly modules: Uint8Array;
}

/**
 * Encodes a UTF-8 string into an ISO/IEC 18004 QR code module matrix (EC Level M,
 * Versions 1–10). Pure TypeScript with zero runtime dependencies.
 */
export function encodeQrMatrix(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  const spec =
    QR_VERSIONS.find((v) => {
      const countBits = v.version <= 9 ? 8 : 16;
      const totalBits = 4 + countBits + bytes.length * 8;
      return Math.ceil(totalBits / 8) <= v.dataCodewords;
    }) ?? QR_VERSIONS[QR_VERSIONS.length - 1]!;

  const maxBytes = spec.dataCodewords - (spec.version <= 9 ? 2 : 3);
  const payload = bytes.length > maxBytes ? bytes.subarray(0, maxBytes) : bytes;

  const bits: number[] = [];
  pushBits(bits, 0b0100, 4); // Byte mode
  pushBits(bits, payload.length, spec.version <= 9 ? 8 : 16);
  for (const byte of payload) pushBits(bits, byte, 8);
  const capacityBits = spec.dataCodewords * 8;
  const terminator = Math.min(4, capacityBits - bits.length);
  pushBits(bits, 0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < bits.length / 8; i += 1) {
    let byte = 0;
    for (let b = 0; b < 8; b += 1) byte = (byte << 1) | (bits[i * 8 + b] ?? 0);
    data[i] = byte;
  }
  const pads = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < spec.dataCodewords; i += 1, p = (p + 1) % 2) {
    data[i] = pads[p] ?? 0xec;
  }

  // Split into RS blocks & interleave
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let i = 0; i < spec.blocks1; i += 1) {
    const block = data.subarray(offset, offset + spec.data1);
    dataBlocks.push(block);
    ecBlocks.push(rsRemainder(block, spec.ecPerBlock));
    offset += spec.data1;
  }
  for (let i = 0; i < spec.blocks2; i += 1) {
    const block = data.subarray(offset, offset + spec.data2);
    dataBlocks.push(block);
    ecBlocks.push(rsRemainder(block, spec.ecPerBlock));
    offset += spec.data2;
  }

  const codewords: number[] = [];
  const maxDataLen = Math.max(spec.data1, spec.data2);
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) codewords.push(block[i] ?? 0);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const block of ecBlocks) codewords.push(block[i] ?? 0);
  }

  const size = spec.size;
  const base = new Uint8Array(size * size);
  const reserved = new Uint8Array(size * size);

  function setFixed(r: number, c: number, dark: boolean): void {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    base[r * size + c] = dark ? 1 : 0;
    reserved[r * size + c] = 1;
  }

  function placeFinder(top: number, left: number): void {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const border = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const center = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFixed(top + dr, left + dc, inside && (border || center));
      }
    }
  }

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    setFixed(6, i, i % 2 === 0);
    setFixed(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  for (const r of spec.alignments) {
    for (const c of spec.alignments) {
      if (reserved[r * size + c] === 1) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFixed(r + dr, c + dc, dark);
        }
      }
    }
  }

  // Dark module & reserve format info areas
  setFixed(size - 8, 8, true);
  for (let i = 0; i < 9; i += 1) {
    if (reserved[8 * size + i] === 0) reserved[8 * size + i] = 1;
    if (reserved[i * size + 8] === 0) reserved[i * size + 8] = 1;
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8 * size + (size - 1 - i)] = 1;
    reserved[(size - 1 - i) * size + 8] = 1;
  }

  // Version info for Version >= 7
  if (spec.version >= 7) {
    const vBits = bchVersionBits(spec.version);
    for (let i = 0; i < 18; i += 1) {
      const dark = ((vBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFixed(a, b, dark);
      setFixed(b, a, dark);
    }
  }

  // Place data bits in upward/downward zig-zag columns
  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx += 1) {
        const c = right - dx;
        if (reserved[r * size + c] === 1) continue;
        const cw = codewords[bitIdx >>> 3] ?? 0;
        const bit = (cw >>> (7 - (bitIdx & 7))) & 1;
        base[r * size + c] = bit;
        bitIdx += 1;
      }
    }
    upward = !upward;
  }

  function applyFormat(grid: Uint8Array, mask: number): void {
    const fmt = bchFormatBits(mask);
    const coords1: readonly (readonly [number, number])[] = [
      [8, 0],
      [8, 1],
      [8, 2],
      [8, 3],
      [8, 4],
      [8, 5],
      [8, 7],
      [8, 8],
      [7, 8],
      [5, 8],
      [4, 8],
      [3, 8],
      [2, 8],
      [1, 8],
      [0, 8],
    ];
    for (let i = 0; i < 15; i += 1) {
      const bit = (fmt >>> (14 - i)) & 1;
      const [r1, c1] = coords1[i] ?? [0, 0];
      grid[r1 * size + c1] = bit;
      if (i < 8) {
        grid[(size - 1 - i) * size + 8] = bit;
      } else {
        grid[8 * size + (size - 15 + i)] = bit;
      }
    }
  }

  let bestGrid = new Uint8Array(base);
  let bestScore = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = new Uint8Array(base);
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (reserved[r * size + c] === 0 && maskBit(mask, r, c)) {
          candidate[r * size + c] = (candidate[r * size + c] ?? 0) ^ 1;
        }
      }
    }
    applyFormat(candidate, mask);
    const score = penaltyScore(candidate, size);
    if (score < bestScore) {
      bestScore = score;
      bestGrid = candidate;
    }
  }

  return { size, modules: bestGrid };
}

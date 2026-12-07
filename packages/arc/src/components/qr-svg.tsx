import { createMemo } from "@barqjs/core";

import { type QrErrorCorrectionLevel, type QrMatrix, encodeQrMatrix } from "./qr-encode.ts";

function qrPath(matrix: QrMatrix, quietZone: number): string {
  const partsOut: string[] = [];
  for (let r = 0; r < matrix.size; r += 1) {
    for (let c = 0; c < matrix.size; c += 1) {
      if (matrix.modules[r * matrix.size + c] === 1) {
        partsOut.push(`M${String(c + quietZone)},${String(r + quietZone)}h1v1h-1z`);
      }
    }
  }
  return partsOut.join("");
}

export interface QrSvgProps {
  value: string;
  quietZone: number;
  size: number;
  level?: QrErrorCorrectionLevel;
  class: string;
}

/** The code itself, which the encoder's module draws once it has loaded. */
export function QrSvg(props: QrSvgProps) {
  const encoded = createMemo((): QrMatrix => encodeQrMatrix(props.value, props.level));
  const path = createMemo(() => qrPath(encoded(), props.quietZone));
  function viewBox(): string {
    const dim = encoded().size + props.quietZone * 2;
    return `0 0 ${String(dim)} ${String(dim)}`;
  }
  return (
    <svg
      class={props.class}
      width={props.size}
      height={props.size}
      viewBox={viewBox()}
      shape-rendering="crispEdges"
      aria-hidden="true"
    >
      <rect width="100%" height="100%" fill="white" />
      <path d={path()} fill="currentColor" />
    </svg>
  );
}

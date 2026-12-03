import { createSignal } from "@barqjs/core";
import {
  FocusPicker,
  type FocusPoint,
  MediaGrid,
  ScaledPreview,
  Stack,
  Text,
  focusPosition,
} from "@barqjs/arc";

const SAMPLE_IMG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#3b82f6"/></linearGradient></defs>
      <rect width="640" height="360" fill="url(#g)"/>
      <circle cx="430" cy="145" r="64" fill="#fbbf24" opacity="0.9"/>
      <path d="M0 300 L180 190 L340 270 L490 175 L640 290 L640 360 L0 360 Z" fill="#0f172a" opacity="0.75"/>
    </svg>`,
  );

interface Asset {
  id: string;
  name: string;
  fact: string;
  src: string | null;
}

const ASSETS: readonly Asset[] = [
  { id: "1", name: "hero-sunrise.svg", fact: "1600×900 · 42 KB", src: SAMPLE_IMG },
  { id: "2", name: "campus-banner.svg", fact: "1920×1080 · 88 KB", src: SAMPLE_IMG },
  { id: "3", name: "brand-guidelines.pdf", fact: "PDF · 1.4 MB", src: null },
  { id: "4", name: "release-notes.md", fact: "Markdown · 12 KB", src: null },
];

export default function MediaFocusDemo() {
  const [focus, setFocus] = createSignal<FocusPoint>({ x: 67, y: 40 }, { ownedWrite: true });
  const [selected, setSelected] = createSignal<ReadonlySet<string>>(new Set(["1"]), {
    ownedWrite: true,
  });

  return (
    <Stack gap={6}>
      <Stack gap={2}>
        <Text size="sm" color="muted">
          {`Active focal point: ${focusPosition(focus())} (drag or use arrow keys)`}
        </Text>
        <FocusPicker
          src={SAMPLE_IMG}
          value={focus()}
          onChange={setFocus}
          hint="Press or drag on the image, or use arrow keys (Shift for 1% precision)."
        />
      </Stack>

      <MediaGrid
        label="Workspace assets"
        items={ASSETS}
        tile={{
          src: (item) => item.src,
          position: () => focusPosition(focus()),
          title: (item) => item.name,
          fact: (item) => item.fact,
        }}
        selection={{
          selected: selected(),
          onChange: setSelected,
        }}
      />

      <ScaledPreview width={960} height={180}>
        <div
          style={{
            padding: "2rem",
            background: "var(--card)",
            color: "var(--foreground)",
            display: "grid",
            gap: "1rem",
          }}
        >
          <h3 style={{ margin: 0, fontSize: "2rem" }}>Scaled desktop template preview</h3>
          <p style={{ margin: 0, color: "var(--muted-foreground)", fontSize: "1.125rem" }}>
            Laid out at 960px logical width and fitted cleanly into a fixed-height card without
            clipping headlines into unreadable pixels.
          </p>
        </div>
      </ScaledPreview>
    </Stack>
  );
}

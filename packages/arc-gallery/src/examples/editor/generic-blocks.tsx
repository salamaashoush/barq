import { createSignal } from "@barqjs/core";
import { Play } from "@barqjs/lucide/icons/play";
import { Button } from "@barqjs/ui/button";

import { asset } from "../../gallery/asset.ts";

import {
  arcLayer as arc,
  edge,
  gap,
  layout,
  place,
  rounded,
  surface,
  type,
} from "@barqjs/arc/style";
import { CodeBlock } from "@barqjs/arc-code";
import {
  BlockEditor,
  type DocumentValue,
  RichTextRenderer,
  codeRunExtension,
} from "@barqjs/arc-editor";

const DEMO_DOC = JSON.stringify({
  root: {
    type: "root",
    version: 1,
    format: "",
    indent: 0,
    direction: "ltr",
    children: [
      {
        type: "heading",
        version: 1,
        tag: "h2",
        format: "",
        indent: 0,
        direction: "ltr",
        children: [
          {
            type: "text",
            version: 1,
            text: "Physics & release metrics",
            format: 0,
            mode: "normal",
            style: "",
            detail: 0,
          },
        ],
      },
      {
        type: "paragraph",
        version: 1,
        format: "",
        indent: 0,
        direction: "ltr",
        children: [
          {
            type: "text",
            version: 1,
            text: "Velocity under constant ",
            format: 0,
            mode: "normal",
            style: "",
            detail: 0,
          },
          {
            type: "term",
            version: 1,
            format: "",
            indent: 0,
            direction: "ltr",
            definition: "Rate of change of velocity with respect to time (m/s²).",
            gloss: "التسارع",
            children: [
              {
                type: "text",
                version: 1,
                text: "acceleration",
                format: 0,
                mode: "normal",
                style: "",
                detail: 0,
              },
            ],
          },
          {
            type: "text",
            version: 1,
            text: " follows ",
            format: 0,
            mode: "normal",
            style: "",
            detail: 0,
          },
          {
            type: "math",
            version: 1,
            latex: "v(t) = v_0 + a t",
          },
          {
            type: "text",
            version: 1,
            text: ", with displacement",
            format: 0,
            mode: "normal",
            style: "",
            detail: 0,
          },
          {
            type: "footnote",
            version: 1,
            note: "Derived from integrating v(t) over [0, t].",
            source: {
              kind: "book",
              style: "apa",
              authors: "Feynman, Richard; Leighton, Robert",
              title: "The Feynman Lectures on Physics",
              container: "Basic Books",
              date: "2011",
              volume: "1",
              issue: "",
              pages: "8-4",
              url: "",
            },
          },
          {
            type: "text",
            version: 1,
            text: ":",
            format: 0,
            mode: "normal",
            style: "",
            detail: 0,
          },
        ],
      },
      {
        type: "paragraph",
        version: 1,
        format: "",
        indent: 0,
        direction: "ltr",
        children: [
          {
            type: "math",
            version: 1,
            latex: "\\Delta x = v_0 t + \\frac{1}{2} a t^2",
            block: true,
          },
        ],
      },
      {
        type: "chart",
        version: 1,
        format: "",
        size: "large",
        chart: {
          kind: "bar",
          title: "P95 request latency by region",
          description: "Click Edit to modify cells or paste rows directly from a spreadsheet.",
          xTitle: "Region",
          yTitle: "Latency",
          labels: ["us-east", "eu-west", "me-central", "ap-south"],
          series: [
            { name: "Before", values: [148, 192, 235, 260] },
            { name: "After", values: [42, 58, 74, 89] },
          ],
          unit: { text: "ms", before: false },
        },
      },
      {
        type: "graph",
        version: 1,
        format: "",
        size: "medium",
        graph: {
          title: "Parabola & tangent line",
          functions: [
            { latex: "0.25x^2 - 3", label: "f(x)" },
            { latex: "x - 4", label: "tangent" },
          ],
          points: [{ x: 2, y: -2, label: "P" }],
          x: { min: -8, max: 8 },
          y: { min: -6, max: 8 },
        },
      },
      {
        type: "diagram",
        version: 1,
        format: "",
        size: "medium",
        src: asset("/media/aurora.svg"),
        alt: "System topology sketch",
        caption: "Whiteboard block (plug in @barqjs/diagram for interactive canvas editing)",
      },
      {
        type: "code",
        version: 1,
        language: "javascript",
        format: "",
        indent: 0,
        direction: "ltr",
        $: { run: "run" },
        children: [
          {
            type: "code-highlight",
            version: 1,
            text: "const v0 = 12, a = 9.8, t = 3;\nconsole.log(v0 * t + 0.5 * a * t * t);",
            format: 0,
            mode: "normal",
            style: "",
            detail: 0,
          },
        ],
      },
      {
        type: "glossary",
        version: 1,
      },
      {
        type: "bibliography",
        version: 1,
      },
    ],
  },
}) as DocumentValue;

const runnerBox = arc(surface.card, layout.column, gap[2], place.padded, {
  marginBlock: "0 1.25em",
});
const runnerHead = arc(layout.row, layout.between, gap[2], type.xs);
const runnerPre = arc(surface.sunken, edge.all, rounded.sm, place.paddedStrip, type.mono, type.xs, {
  margin: "0px",
  whiteSpace: "pre-wrap",
});

interface InlineRunnerProps {
  code: string;
  language?: string;
}

function InlineRunner(props: InlineRunnerProps) {
  const [output, setOutput] = createSignal<string | null>(null, { ownedWrite: true });
  return (
    <div class={runnerBox} data-slot="code-runner-demo">
      <div class={runnerHead}>
        <span>{`${props.language ?? "code"} · runnable`}</span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onPress={() => setOutput("80.1  (computed in 0.2ms)")}
        >
          <Play aria-hidden="true" />
          Run
        </Button>
      </div>
      <CodeBlock code={props.code} language={props.language} />
      {output() !== null ? (
        <pre class={runnerPre} data-slot="code-runner-output">
          {`> ${output() ?? ""}`}
        </pre>
      ) : null}
    </div>
  );
}

export default function GenericBlocksDemo() {
  return (
    <div class={arc(layout.column, gap[6])}>
      <BlockEditor defaultValue={DEMO_DOC} label="Document with generic blocks" />
      <div class={arc(layout.column, gap[2])}>
        <p class={arc(type.label)}>Reader view (RichTextRenderer with runnable code slot)</p>
        <RichTextRenderer
          value={DEMO_DOC}
          extensions={[
            codeRunExtension({
              renderRunner: ({ code, language }) => (
                <InlineRunner code={code} language={language} />
              ),
            }),
          ]}
        />
      </div>
    </div>
  );
}

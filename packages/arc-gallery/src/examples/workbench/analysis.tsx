import { createSignal } from "@barqjs/core";
import { type SourceLocation, Text, documentName, toast } from "@barqjs/arc";
import { arcLayer as arc, edge, gap, layout, space, surface } from "@barqjs/arc/style";
import {
  FindingDetail,
  type ResultGrouping,
  type ResultItem,
  ResultTree,
  type TraceStep,
  resultTreeControls,
  sarifLog,
} from "@barqjs/arc-workbench";
import { Box } from "@barqjs/lucide/icons/box";
import { Crosshair } from "@barqjs/lucide/icons/crosshair";

const FILE = "file:///workspace/src/registry.compact";

interface Place {
  text: string;
  line: number;
  column?: number;
}

interface Circuit {
  rows: number;
  k: number;
}

interface Finding {
  rule: string;
  title: string;
  circuit: string;
  message: string;
  fix: string;
  source: Place;
  sink: Place;
}

const FINDINGS: Readonly<Record<string, Finding>> = {
  f1: {
    rule: "MP001",
    title: "Direct witness disclosure",
    circuit: "incrementBy",
    message: "Witness `localCount` reaches the exported return",
    fix: "Commit to the value with `persistentCommit` and return the commitment instead.",
    source: { text: "witness localCount", line: 23 },
    sink: { text: "exported return", line: 28, column: 10 },
  },
  f2: {
    rule: "MP005",
    title: "Unconstrained witness",
    circuit: "incrementBy",
    message: "Witness `nonce` is read but never constrained",
    fix: "Assert a property of `nonce`, or remove the witness if the circuit does not need it.",
    source: { text: "witness nonce", line: 24 },
    sink: { text: "no assert", line: 30, column: 3 },
  },
  f3: {
    rule: "MP003",
    title: "Implicit control-flow leak",
    circuit: "transfer",
    message: "A branch on `balance` decides which ledger write happens",
    fix: "Write to the ledger on both branches, or branch on a public value.",
    source: { text: "witness balance", line: 41 },
    sink: { text: "ledger round (Counter.increment)", line: 47, column: 5 },
  },
};

const SEVERITY: Readonly<Record<string, string>> = {
  MP001: "error",
  MP003: "warning",
  MP005: "info",
};

const CIRCUITS: Readonly<Record<string, Circuit>> = {
  incrementBy: { rows: 74, k: 7 },
  transfer: { rows: 118, k: 7 },
};

function circuitRow(name: string): ResultItem {
  const circuit = CIRCUITS[name] ?? { rows: 0, k: 0 };
  const capacity = 2 ** circuit.k;
  return {
    id: `circuit:${name}`,
    label: name,
    icon: Box,
    description: `k=${String(circuit.k)}, ${String(circuit.rows)} of ${String(capacity)} rows`,
    meter: {
      value: circuit.rows,
      max: capacity,
      label: `${name} rows used`,
      tone: circuit.rows / capacity > 0.85 ? "warning" : "info",
    },
  };
}

const ITEMS: ResultItem[] = Object.entries(FINDINGS).map(([id, finding]) => ({
  id,
  label: finding.message,
  status: SEVERITY[finding.rule] ?? "info",
  code: { value: finding.rule },
  location: { uri: FILE, line: finding.sink.line, column: finding.sink.column },
  related: [
    {
      message: `${finding.source.text} is declared here`,
      location: { uri: FILE, line: finding.source.line },
    },
  ],
  keys: { circuit: finding.circuit, rule: finding.rule },
}));

const GROUPINGS: ResultGrouping[] = [
  { id: "circuit", label: "Circuit", group: (item) => [circuitRow(item.keys?.["circuit"] ?? "")] },
  {
    id: "rule",
    label: "Rule",
    group: (item) => {
      const rule = item.keys?.["rule"] ?? "";
      const finding = Object.values(FINDINGS).find((one) => one.rule === rule);
      return [{ id: `rule:${rule}`, label: `${rule} ${finding?.title ?? ""}` }];
    },
  },
];

const styles = {
  frame: arc(layout.column, surface.bordered, { blockSize: "26rem", minBlockSize: "0px" }),
  bar: arc(layout.row, gap[2], edge.bottom, layout.noShrink, {
    blockSize: space.x8,
    paddingInlineStart: space.x3,
    paddingInlineEnd: space.x1,
  }),
  title: arc(layout.grow, {
    fontSize: "0.6875rem",
    fontWeight: 600,
    letterSpacing: "0.05em",
    textTransform: "uppercase",
  }),
};

function flowOf(finding: Finding): TraceStep[] {
  return [
    {
      id: "source",
      kind: "source",
      text: finding.source.text,
      location: { uri: FILE, line: finding.source.line },
    },
    { id: "circuit", kind: "through", text: `circuit ${finding.circuit}` },
    {
      id: "sink",
      kind: "sink",
      text: finding.sink.text,
      location: { uri: FILE, line: finding.sink.line, column: finding.sink.column },
    },
  ];
}

export default function AnalysisExample() {
  const controls = resultTreeControls();
  const Controls = controls.Controls;
  const [went, setWent] = createSignal<SourceLocation | undefined>(undefined);
  function reveal(location: SourceLocation | undefined): void {
    if (location !== undefined) setWent(location);
  }
  return (
    <div class={arc(layout.column, gap[3])}>
      <div class={styles.frame}>
        <div class={styles.bar}>
          <span class={styles.title}>Analysis</span>
          <Controls />
        </div>
        <ResultTree
          flush
          aria-label="Analysis"
          storageKey="gallery-analysis"
          items={ITEMS}
          groupings={GROUPINGS}
          controls={controls}
          defaultSelected="f1"
          onOpen={(_, how) => reveal(how.location)}
          actions={(item) =>
            FINDINGS[item.id] === undefined
              ? []
              : [
                  {
                    id: "sink",
                    label: "Go to sink",
                    icon: Crosshair,
                    onAction: () => reveal(item.location),
                  },
                ]
          }
          detail={(item) => {
            const finding = FINDINGS[item.id];
            if (finding === undefined) {
              const circuit = CIRCUITS[item.label];
              return circuit === undefined ? null : (
                <FindingDetail
                  title={item.label}
                  message={item.description ?? ""}
                  facts={[
                    { id: "k", term: "k", details: String(circuit.k) },
                    { id: "rows", term: "Rows used", details: String(circuit.rows) },
                    { id: "capacity", term: "Capacity", details: String(2 ** circuit.k) },
                  ]}
                />
              );
            }
            return (
              <FindingDetail
                status={item.status}
                title={finding.title}
                code={{ value: finding.rule, href: `https://example.com/rules/${finding.rule}` }}
                message={finding.message}
                flow={flowOf(finding)}
                onFlowSelect={(step) => reveal(step.location)}
                fix={finding.fix}
                actions={[
                  { id: "sink", label: "Go to sink", onAction: () => reveal(item.location) },
                  {
                    id: "sarif",
                    label: "Copy as SARIF",
                    onAction: () => {
                      const log = sarifLog({ name: "privacy-audit" }, [item]);
                      void navigator.clipboard
                        ?.writeText(JSON.stringify(log, null, 2))
                        .then(() => toast("Copied the finding as SARIF"));
                    },
                  },
                ]}
              />
            );
          }}
        />
      </div>
      <div role="status">
        <Text size="sm" color="muted">
          {went() === undefined
            ? "Press a finding to show its line, or Enter to go there."
            : `Showed ${documentName(went()?.uri ?? "")}, line ${String(went()?.line ?? 1)}`}
        </Text>
      </div>
    </div>
  );
}

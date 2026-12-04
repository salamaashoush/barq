import { createSignal } from "@barqjs/core";
import { Button, IconButton, ThemeToggle, ToolbarSeparator } from "@barqjs/arc";
import {
  ConsoleLogView,
  DocumentArea,
  type DocumentEditor,
  FileExplorer,
  type LogEntry,
  ProblemsPanel,
  StatusBar,
  Workbench,
  type WorkbenchHandle,
  type WorkbenchView,
  openDocuments,
  problemCounts,
  virtualFs,
} from "@barqjs/arc-workbench";
import { CodeEditor } from "@barqjs/arc-code";
import { EmptyState } from "@barqjs/arc";
import { layout, place, surface } from "@barqjs/arc/style";
import { layer } from "@barqjs/css";
import { Calculator as CalculatorIcon } from "@barqjs/lucide/icons/calculator";
import { Eraser } from "@barqjs/lucide/icons/eraser";
import { FileCode } from "@barqjs/lucide/icons/file-code";
import { Files } from "@barqjs/lucide/icons/files";
import { Globe } from "@barqjs/lucide/icons/globe";
import { Play } from "@barqjs/lucide/icons/play";
import { Search } from "@barqjs/lucide/icons/search";

import { Calculator, WORKSPACE } from "../files/data.ts";
import { PROBLEMS } from "./data.ts";

const demo = layer("demo");
const frame = demo(surface.bordered, layout.clip, { height: "40rem" });
const note = demo(place.padded);

export default function WorkbenchParts() {
  const fs = virtualFs(WORKSPACE);
  const calculator = new Calculator();
  const docs = openDocuments({ fs, initial: ["src/main.calc", "src/rates.calc"] });
  const [output, setOutput] = createSignal<LogEntry[]>([]);
  let layout_: WorkbenchHandle | undefined;

  async function run(): Promise<void> {
    const path = docs.active();
    if (path === undefined) return;
    const lines: LogEntry[] = [];
    const signal = new AbortController().signal;
    for await (const out of calculator.run(fs.read(path) ?? "", signal)) {
      lines.push({
        id: String(output().length + lines.length),
        level: out.kind === "error" ? "error" : "log",
        text: out.text,
      });
    }
    setOutput([...output(), ...lines]);
    layout_?.showPanel("output");
  }

  const views: readonly WorkbenchView[] = [
    {
      id: "files",
      label: "Explorer",
      icon: <Files />,
      keys: "mod+shift+e",
      content: () => (
        <FileExplorer
          fs={fs}
          title="Explorer"
          activePath={docs.active()}
          onOpen={(path) => docs.open(path, { preview: true })}
          fill
        />
      ),
    },
    {
      id: "search",
      label: "Search",
      icon: <Search />,
      badge: 2,
      content: () => <p class={note}>Search the workspace here.</p>,
    },
  ];

  const editors: readonly DocumentEditor[] = [
    {
      id: "calc",
      matches: (id) => docs.isFile(id),
      label: (id) => ({ label: id.slice(id.lastIndexOf("/") + 1), title: id, icon: <FileCode /> }),
      actions: () => (
        <IconButton label="Run file" size="sm" tooltipSide="bottom" onPress={() => void run()}>
          <Play />
        </IconButton>
      ),
      render: (doc) => (
        <CodeEditor
          class={place.fill}
          label={doc.id}
          value={fs.read(doc.id) ?? ""}
          onChange={(text) => fs.write(doc.id, text)}
          readOnly={doc.readOnly}
          flush
          minHeight="100%"
          maxHeight="100%"
        />
      ),
    },
  ];

  return (
    <div class={frame} data-scale="ide" data-density="compact">
      <Workbench
        fill="parent"
        aria-label="Calculator playground"
        storageKey="gallery-workbench-parts"
        handle={(given) => {
          layout_ = given;
        }}
        brand={{ mark: <CalculatorIcon />, title: "Calc" }}
        project={{ label: "Rates", onPress: () => docs.open("README.md") }}
        barEnd={
          <>
            <Button size="sm" variant="outline" onPress={() => layout_?.toggleAside()}>
              <Globe aria-hidden="true" />
              Preview
            </Button>
            <Button size="sm" onPress={() => void run()}>
              <Play aria-hidden="true" />
              Run
            </Button>
            <ToolbarSeparator />
            <ThemeToggle size="icon-sm" />
          </>
        }
        views={views}
        panels={[
          {
            id: "output",
            label: "Output",
            keys: "g o",
            actions: () => (
              <IconButton
                label="Clear output"
                size="sm"
                tooltipSide="bottom"
                isDisabled={output().length === 0}
                onPress={() => setOutput([])}
              >
                <Eraser />
              </IconButton>
            ),
            content: () => (
              <ConsoleLogView entries={output()} height="100%" flush aria-label="Output" />
            ),
          },
          {
            id: "problems",
            label: "Problems",
            count: PROBLEMS.length,
            keys: "g p",
            content: () => <ProblemsPanel flush problems={PROBLEMS} />,
          },
        ]}
        aside={{
          label: "Preview",
          content: () => <p class={note}>The running program draws here.</p>,
        }}
        status={
          <StatusBar
            problems={problemCounts(PROBLEMS)}
            onProblemsClick={() => layout_?.showPanel("problems")}
            cursor={{ line: 1, column: 1 }}
            language="Calc"
          />
        }
      >
        <DocumentArea
          aria-label="Open files"
          documents={docs}
          editors={editors}
          empty={
            <EmptyState
              placement="section"
              icon={<FileCode />}
              heading="No file open"
              description="Open a file from the Explorer."
            />
          }
        />
      </Workbench>
    </div>
  );
}

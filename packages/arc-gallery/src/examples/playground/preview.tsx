import { Show, createSignal, onCleanup } from "@barqjs/core";
import { Text } from "@barqjs/arc";
import { bg, layout, surface } from "@barqjs/arc/style";
import { CodeEditor } from "@barqjs/arc-code";
import { PREVIEW_COMPILER, PreviewFrame, previewServer } from "@barqjs/arc-playground";
import { FileExplorer, ProblemsPanel, virtualFs } from "@barqjs/arc-workbench";
import { layer } from "@barqjs/css";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@barqjs/ui/resizable";
import { isServer } from "@barqjs/web";

import { ORBIT, ORBIT_IMPORTS } from "./orbit.ts";

const demo = layer("demo");
const frame = demo(bg.page, surface.bordered, layout.clip, { height: "40rem" });
const centred = demo(layout.centre, { height: "100%" });

const ORIGIN = import.meta.env.VITE_PREVIEW_ORIGIN ?? "";

function extension(path: string): string {
  return path.slice(path.lastIndexOf(".") + 1);
}

export default function PreviewExample() {
  const fs = virtualFs(ORBIT);
  const server =
    isServer || ORIGIN === ""
      ? undefined
      : previewServer({ fs, imports: ORBIT_IMPORTS, wasmURL: ORIGIN + PREVIEW_COMPILER });
  onCleanup(() => server?.dispose());
  const [active, setActive] = createSignal("src/App.tsx");

  return (
    <div class={frame}>
      <ResizablePanelGroup autoSaveId="gallery-preview" orientation="vertical">
        <ResizablePanel id="preview-main" defaultSize={78}>
          <ResizablePanelGroup autoSaveId="gallery-preview-main">
            <ResizablePanel id="preview-files" defaultSize={20} minSize="10rem">
              <FileExplorer
                fs={fs}
                title="Orbit"
                fill
                activePath={active()}
                onOpen={(path) => setActive(path)}
              />
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel id="preview-editor" defaultSize={38}>
              <Show
                when={fs.read(active()) !== undefined}
                fallback={
                  <div class={centred}>
                    <Text color="muted">
                      {`${active()} is binary, ${String(fs.readBytes(active())?.length ?? 0)} bytes.`}
                    </Text>
                  </div>
                }
              >
                <CodeEditor
                  label={active()}
                  value={fs.read(active()) ?? ""}
                  onChange={(text) => fs.write(active(), text)}
                  language={extension(active())}
                  flush
                  minHeight="100%"
                />
              </Show>
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel id="preview-page" defaultSize={42}>
              <Show
                when={server !== undefined}
                fallback={
                  <div class={centred}>
                    <Text color="muted">
                      The preview runs on its own origin, which the gallery's dev server starts.
                    </Text>
                  </div>
                }
              >
                <PreviewFrame server={server!} origin={ORIGIN} />
              </Show>
            </ResizablePanel>
          </ResizablePanelGroup>
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel id="preview-problems" defaultSize={22}>
          <ProblemsPanel
            problems={server?.status().problems ?? []}
            flush
            onSelect={(location) => setActive(location.uri)}
          />
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}

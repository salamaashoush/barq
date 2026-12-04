import { Show, createSignal, onCleanup } from "@barqjs/core";
import { Tabs, TabsContent, TabsList, TabsTrigger, Text } from "@barqjs/arc";
import { bg, layout, surface } from "@barqjs/arc/style";
import { CodeEditor } from "@barqjs/arc-code";
import {
  PREVIEW_COMPILER,
  PREVIEW_REFRESH,
  PreviewConsoleView,
  PreviewFrame,
  previewConsole,
  previewServer,
} from "@barqjs/arc-playground";
import {
  FileExplorer,
  ProblemsPanel,
  StatusBar,
  StatusBarItem,
  problemCounts,
  virtualFs,
} from "@barqjs/arc-workbench";
import { layer } from "@barqjs/css";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@barqjs/ui/resizable";
import { isServer } from "@barqjs/web";

import { ORBIT } from "./orbit.ts";

const demo = layer("demo");
const frame = demo(bg.page, surface.bordered, layout.clip, layout.column, { height: "52rem" });
const body = demo(layout.grow, layout.minZeroBlock);
const centred = demo(layout.centre, { height: "100%" });
const panel = demo(layout.column, { height: "100%" });
const panelBody = demo(layout.grow, layout.minZeroBlock);

const ORIGIN = import.meta.env.VITE_PREVIEW_ORIGIN ?? "";

function extension(path: string): string {
  return path.slice(path.lastIndexOf(".") + 1);
}

export default function PreviewExample() {
  const fs = virtualFs(ORBIT);
  const server =
    isServer || ORIGIN === ""
      ? undefined
      : previewServer({
          fs,
          wasmURL: ORIGIN + PREVIEW_COMPILER,
          refreshURL: ORIGIN + PREVIEW_REFRESH,
          npm: {},
        });
  const log = server === undefined ? undefined : previewConsole({ server, origin: ORIGIN });
  onCleanup(() => {
    log?.dispose();
    server?.dispose();
  });
  const [active, setActive] = createSignal("src/App.tsx");
  const [tab, setTab] = createSignal("console");
  function counts() {
    return problemCounts(server?.status().problems ?? []);
  }

  return (
    <div class={frame}>
      <div class={body}>
        <ResizablePanelGroup autoSaveId="gallery-preview" orientation="vertical">
          <ResizablePanel id="preview-main" defaultSize={56}>
            <ResizablePanelGroup autoSaveId="gallery-preview-main">
              <ResizablePanel id="preview-files" defaultSize={18} minSize="10rem">
                <FileExplorer
                  fs={fs}
                  title="Orbit"
                  fill
                  activePath={active()}
                  onOpen={(path) => setActive(path)}
                />
              </ResizablePanel>
              <ResizableHandle withHandle />
              <ResizablePanel id="preview-editor" defaultSize={40}>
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
                  when={server !== undefined && log !== undefined}
                  fallback={
                    <div class={centred}>
                      <Text color="muted">
                        The preview runs on its own origin, which the gallery's dev server starts.
                      </Text>
                    </div>
                  }
                >
                  <PreviewFrame
                    server={server!}
                    origin={ORIGIN}
                    console={log}
                    onOpenLocation={(location) => setActive(location.uri)}
                  />
                </Show>
              </ResizablePanel>
            </ResizablePanelGroup>
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel id="preview-panel" defaultSize={44}>
            <Tabs class={panel} value={tab()} onValueChange={(value: string) => setTab(value)}>
              <TabsList variant="line">
                <TabsTrigger value="console">{`Console ${String(log?.entries().length ?? 0)}`}</TabsTrigger>
                <TabsTrigger value="problems">
                  {`Problems ${String((server?.status().problems ?? []).length)}`}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="console" class={panelBody}>
                <Show when={log}>
                  {(shown) => (
                    <PreviewConsoleView
                      console={shown()}
                      height="100%"
                      flush
                      onOpenLocation={(location) => setActive(location.uri)}
                    />
                  )}
                </Show>
              </TabsContent>
              <TabsContent value="problems" class={panelBody}>
                <ProblemsPanel
                  problems={server?.status().problems ?? []}
                  flush
                  onSelect={(location) => setActive(location.uri)}
                />
              </TabsContent>
            </Tabs>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
      <StatusBar
        problems={{ error: counts().error, warning: counts().warning }}
        onProblemsClick={() => setTab("problems")}
        end={
          <StatusBarItem onPress={() => setTab("console")} label="Console">
            {`Console: ${String(log?.counts().error ?? 0)} errors, ${String(log?.counts().warn ?? 0)} warnings`}
          </StatusBarItem>
        }
      />
    </div>
  );
}

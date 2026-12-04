import { Show, createSignal, onCleanup } from "@barqjs/core";
import { Text } from "@barqjs/arc";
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
import { FileExplorer, virtualFs } from "@barqjs/arc-workbench";
import { layer } from "@barqjs/css";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@barqjs/ui/resizable";
import { isServer } from "@barqjs/web";

import { PULSE } from "./pulse.ts";

const demo = layer("demo");
const frame = demo(bg.page, surface.bordered, layout.clip, { height: "44rem" });
const centred = demo(layout.centre, { height: "100%" });

const ORIGIN = import.meta.env.VITE_PREVIEW_ORIGIN ?? "";

function extension(path: string): string {
  return path.slice(path.lastIndexOf(".") + 1);
}

export default function LiveReloadExample() {
  const fs = virtualFs(PULSE);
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
  const [active, setActive] = createSignal("src/Counter.tsx");

  return (
    <div class={frame}>
      <ResizablePanelGroup autoSaveId="gallery-live-reload">
        <ResizablePanel id="live-reload-files" defaultSize={18} minSize="10rem">
          <FileExplorer
            fs={fs}
            title="Pulse"
            fill
            activePath={active()}
            onOpen={(path) => setActive(path)}
          />
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel id="live-reload-editor" defaultSize={40}>
          <CodeEditor
            label={active()}
            value={fs.read(active()) ?? ""}
            onChange={(text) => fs.write(active(), text)}
            language={extension(active())}
            flush
            minHeight="100%"
          />
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel id="live-reload-page" defaultSize={42}>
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
            <ResizablePanelGroup autoSaveId="gallery-live-reload-page" orientation="vertical">
              <ResizablePanel id="live-reload-frame" defaultSize={64}>
                <PreviewFrame
                  server={server!}
                  origin={ORIGIN}
                  console={log}
                  onOpenLocation={(location) => setActive(location.uri)}
                />
              </ResizablePanel>
              <ResizableHandle withHandle />
              <ResizablePanel id="live-reload-console" defaultSize={36}>
                <PreviewConsoleView
                  console={log!}
                  height="100%"
                  flush
                  onOpenLocation={(location) => setActive(location.uri)}
                />
              </ResizablePanel>
            </ResizablePanelGroup>
          </Show>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}

import { createSignal, onCleanup } from "@barqjs/core";
import { Button, Inline, Stack, Text } from "@barqjs/arc";
import { layout, surface } from "@barqjs/arc/style";
import type { ClientStatus, ProgressTask } from "@barqjs/arc-code/language";
import { StatusBar, StatusBarItem, type StatusTask, problemCounts } from "@barqjs/arc-workbench";
import { layer } from "@barqjs/css";
import { GitBranch } from "@barqjs/lucide/icons/git-branch";
import { Wifi } from "@barqjs/lucide/icons/wifi";

import { PROBLEMS } from "./data.ts";

const demo = layer("demo");
const frame = demo(surface.bordered, layout.clip);
const bar = demo({ borderBlockStartWidth: "0px" });

export default function StatusBarExample() {
  const [progress, setProgress] = createSignal(0.15);
  const [indexing, setIndexing] = createSignal(true);
  const [said, setSaid] = createSignal("");
  const [server, setServer] = createSignal<ClientStatus>("connecting");
  const [serverWork, setServerWork] = createSignal<readonly ProgressTask[]>([]);
  function nextServerState(): void {
    if (server() === "connecting") {
      setServer("ready");
      setServerWork([{ token: 1, title: "Checking", message: "rates.calc", cancellable: false }]);
    } else if (server() === "ready") {
      setServer("failed");
      setServerWork([]);
    } else {
      setServer("connecting");
    }
  }
  const timer = setInterval(() => setProgress((now) => (now >= 1 ? 0 : now + 0.05)), 400);
  onCleanup(() => clearInterval(timer));
  function tasks(): StatusTask[] {
    return [
      ...(indexing() ? [{ id: "index", label: "Indexing the workspace" }] : []),
      { id: "build", label: "Building to wasm", progress: progress() },
    ];
  }
  return (
    <Stack gap={4}>
      <div class={frame}>
        <StatusBar
          class={bar}
          start={
            <StatusBarItem>
              <GitBranch aria-hidden="true" />
              main
            </StatusBarItem>
          }
          end={
            <>
              <StatusBarItem priority="low">UTF-8</StatusBarItem>
              <StatusBarItem label="Language server connected" priority="low">
                <Wifi aria-hidden="true" />
              </StatusBarItem>
            </>
          }
          problems={problemCounts(PROBLEMS)}
          onProblemsClick={() => setSaid("Opened the problems panel")}
          server={{ status: server, progress: serverWork }}
          serverName="Calc language server"
          onServerClick={() => setSaid("Asked the language server how it is")}
          tasks={tasks()}
          cursor={{ line: 12, column: 5, selected: 14 }}
          language="Toy"
          onLanguageClick={() => setSaid("Opened the language picker")}
        />
      </div>
      <Inline gap={2}>
        <Button size="sm" variant="outline" onPress={() => setIndexing(!indexing())}>
          {indexing() ? "Finish indexing" : "Index again"}
        </Button>
        <Button size="sm" variant="outline" onPress={nextServerState}>
          {server() === "connecting"
            ? "Server ready"
            : server() === "ready"
              ? "Stop the server"
              : "Start the server"}
        </Button>
        <div role="status">
          <Text size="sm" color="muted">
            {said()}
          </Text>
        </div>
      </Inline>
      <div class={frame}>
        <StatusBar
          class={bar}
          problems={{ error: 0, warning: 0 }}
          cursor={{ line: 1, column: 1 }}
          language="JSON"
        />
      </div>
    </Stack>
  );
}

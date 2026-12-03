import { CodeBlock } from "@barqjs/arc-code";
import { Grid, Stack, Text } from "@barqjs/arc";
import { space } from "@barqjs/arc/style";
import { FileExplorer, virtualFs } from "@barqjs/arc-workbench";
import { Show, createSignal } from "@barqjs/core";
import { layer } from "@barqjs/css";

import { WORKSPACE } from "./data.ts";

const demo = layer("demo");
const statusNote = demo({ paddingInline: space.x3 });

export default function FileExplorerExample() {
  const fs = virtualFs(WORKSPACE);
  const [open, setOpen] = createSignal<string | undefined>("src/main.calc");
  const [log, setLog] = createSignal<string[]>([]);
  function heard(line: string): void {
    setLog([line, ...log()].slice(0, 4));
  }
  return (
    <Grid columns={{ base: 1, md: 2 }} gap={6} align="start">
      <Stack gap={3}>
        <FileExplorer
          fs={fs}
          title="Calculator"
          activePath={open()}
          onOpen={setOpen}
          dirtyPaths={["src/rates.calc"]}
          onCreate={(path, kind) => heard(`made ${kind} ${path}`)}
          onMove={(from, to) => {
            heard(`moved ${from} to ${to}`);
            const current = open();
            if (current !== undefined && (current === from || current.startsWith(`${from}/`))) {
              setOpen(to + current.slice(from.length));
            }
          }}
          onDelete={(path) => heard(`deleted ${path}`)}
        />
        <Stack gap={1} class={statusNote}>
          <Text size="sm" color="muted">
            {open() === undefined ? (
              "Nothing open"
            ) : (
              <>
                Open:{" "}
                <Text as="span" size="sm" mono>
                  {open()}
                </Text>
              </>
            )}
          </Text>
          <Show when={log().length > 0}>
            <Text size="xs" color="muted">
              {log().join(" · ")}
            </Text>
          </Show>
        </Stack>
        <FileExplorer fs={virtualFs({ "README.md": "" })} title="Shared with you" readOnly />
        <FileExplorer fs={virtualFs()} title="New project" empty="No files yet. Add one above." />
      </Stack>
      <CodeBlock
        filename="workspace.json"
        language="json"
        code={JSON.stringify(fs.toJSON(), null, 2)}
        maxHeight={428}
      />
    </Grid>
  );
}

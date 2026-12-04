import { For } from "@barqjs/core";
import {
  Button,
  Inline,
  SettingsView,
  Stack,
  Text,
  defineSettings,
  openCommandMenu,
  useCommands,
} from "@barqjs/arc";
import { layout, surface } from "@barqjs/arc/style";
import { layer } from "@barqjs/css";

const demo = layer("demo");
const pane = demo(surface.bordered, layout.clip, { inlineSize: "18rem" });

const SETTINGS = {
  references: {
    label: "Reference counts",
    description: "Over each definition, opening its references.",
    type: "boolean",
    default: true,
    commands: { on: "Show reference counts", off: "Hide reference counts" },
  },
  hints: {
    label: "Parameter names",
    description: "Before each argument of a call.",
    type: "boolean",
    default: false,
    commands: { on: "Show parameter names", off: "Hide parameter names" },
  },
  target: {
    label: "Target",
    description: "What the checker compiles for.",
    type: "choice",
    default: "web",
    options: [
      { value: "web", label: "Web" },
      { value: "node", label: "Node" },
      { value: "wasm", label: "Wasm" },
    ],
  },
} as const;

export default function EditorSettings() {
  const settings = defineSettings("gallery-editor-settings", SETTINGS);
  useCommands(() => [{ heading: "Settings", actions: settings.commands() }]);
  return (
    <Stack gap={3}>
      <Inline gap={3} align="start">
        <div class={pane} data-scale="ide" data-density="compact">
          <SettingsView settings={settings} />
        </div>
        <Stack gap={2}>
          <Text size="sm" weight="medium">
            Kept for the next visit
          </Text>
          <For each={() => Object.entries(settings.values())}>
            {([key, value]: [string, unknown]) => (
              <Text size="sm" color="muted">
                {`${key}: ${String(value)}`}
              </Text>
            )}
          </For>
          <Inline gap={2}>
            <Button size="sm" variant="outline" onPress={() => openCommandMenu()}>
              Settings in the palette
            </Button>
            <Button size="sm" variant="ghost" onPress={() => settings.reset()}>
              Reset all
            </Button>
          </Inline>
        </Stack>
      </Inline>
    </Stack>
  );
}

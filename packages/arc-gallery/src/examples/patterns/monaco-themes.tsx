import { For, createSignal } from "@barqjs/core";
import { Button, Inline, Stack, Text } from "@barqjs/arc";
import { MONACO_THEMES, MonacoEditor, type MonacoThemeName } from "@barqjs/arc-monaco";

const SAMPLE_CODE = `(module coin GOVERNANCE
  (defun create-account (name:string guard:guard)
    (insert accounts name
      { "balance": 0.0
      , "guard": guard }))

  ;; Notice: clean vertical guides without harsh yellow horizontal underline
  (create-account "alice" (read-keyset 'alice))
  (create-account "bob" (read-keyset 'bob))
  (mint "alice" 100.0))
`;

export default function MonacoThemesDemo() {
  const [theme, setTheme] = createSignal<MonacoThemeName>("tokyo-night", { ownedWrite: true });

  return (
    <Stack gap={3}>
      <Inline gap={1.5}>
        <For each={MONACO_THEMES}>
          {(preset) => (
            <Button
              size="sm"
              variant={theme() === preset.id ? "default" : "outline"}
              onPress={() => setTheme(preset.id)}
            >
              <span
                aria-hidden="true"
                style={{
                  display: "inline-block",
                  width: "0.625rem",
                  height: "0.625rem",
                  borderRadius: "9999px",
                  backgroundColor: preset.preview.bg,
                  border: `2px solid ${preset.preview.accent}`,
                }}
              />
              {preset.label}
            </Button>
          )}
        </For>
      </Inline>
      <Text size="xs" color="muted">
        {`Active Monaco theme: ${theme()}`}
      </Text>
      <MonacoEditor
        value={SAMPLE_CODE}
        language="clojure"
        theme={theme()}
        minHeight={240}
        label="Monaco theme showcase"
      />
    </Stack>
  );
}

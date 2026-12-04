import { Show, createSignal, onSettled } from "@barqjs/core";
import { SegmentedControl, Stack, Text } from "@barqjs/arc";
import { languageLabel, languageOfPath } from "@barqjs/arc-code/language";
import {
  MonacoEditor,
  defineMonacoLanguage,
  editorCommands,
  loadMonaco,
  type monaco,
} from "@barqjs/arc-monaco";

const FILES: Readonly<Record<string, string>> = {
  "main.calc": `# Interest on a deposit
let rate = 0.035
fn grow(amount, years) {
  return amount * (1 + rate) ^ years
}
print(grow(1000, 10)) == nil
`,
  "calc.toml": `[project]
name = "rates"
entry = "main.calc"

[[targets]]
kind = "web"
optimise = true
`,
};

export default function MonacoLanguage() {
  const [file, setFile] = createSignal("main.calc");
  const [editor, setEditor] = createSignal<monaco.editor.ICodeEditor | undefined>(undefined, {
    ownedWrite: true,
  });
  const [defined, setDefined] = createSignal(false, { ownedWrite: true });
  editorCommands(editor);
  // Before any model opens, so Monaco knows a `.calc` file by its ending.
  onSettled(() => {
    void loadMonaco().then((m) => {
      defineMonacoLanguage(m, {
        name: "calc",
        label: "Calc",
        extensions: [".calc"],
        keywords: ["let", "fn", "return", "if", "else"],
        constants: ["true", "false", "nil"],
        builtins: ["print"],
        operators: ["==", "+", "-", "*", "/", "^", "="],
        comments: { line: "#" },
      });
      setDefined(true);
    });
  });
  return (
    <Stack gap={3}>
      <SegmentedControl
        aria-label="File"
        size="sm"
        items={Object.keys(FILES).map((path) => ({ value: path, label: path }))}
        value={file()}
        onChange={setFile}
      />
      <Show when={defined()}>
        <MonacoEditor
          uri={`file:///gallery/${file()}`}
          value={FILES[file()] ?? ""}
          minHeight={220}
          label={file()}
          onEditor={(created) => {
            setEditor(created);
            return () => setEditor(undefined);
          }}
        />
      </Show>
      <Text size="xs" color="muted">
        {`${languageLabel(languageOfPath(file()))}: its language comes from the file's ending; Format, Rename and the rest are in the palette.`}
      </Text>
    </Stack>
  );
}

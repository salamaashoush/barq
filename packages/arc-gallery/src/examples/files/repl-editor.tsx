import { layout } from "@barqjs/arc/style";
import { Repl, type ReplInputField } from "@barqjs/arc-workbench";
import { CodeEditor } from "@barqjs/arc-code";
import { layer } from "@barqjs/css";

import { Calculator } from "./data.ts";

const demo = layer("demo");
const compactInput = demo(layout.grow, layout.minZero, {
  "--code-pad-y": "0px",
  "--code-pad-x": "0px",
});

interface EditorFieldProps {
  field: ReplInputField;
}

function EditorField(props: EditorFieldProps) {
  return (
    <CodeEditor
      class={compactInput}
      value={props.field.value()}
      onChange={(text) => props.field.setValue(text)}
      language="typescript"
      placeholder="Type an expression and press Enter"
      minHeight="1.25rem"
      lineNumbers={false}
      flush
      label={props.field.label}
      id={props.field.id}
      onView={(view) => {
        function onKey(event: KeyboardEvent): void {
          const head = view.state.selection.main;
          const line = view.state.doc.lineAt(head.head).number;
          const caret = {
            onFirstLine: head.empty && line === 1,
            onLastLine: head.empty && line === view.state.doc.lines,
          };
          if (props.field.keyDown(event, caret)) event.stopImmediatePropagation();
        }
        view.contentDOM.addEventListener("keydown", onKey, true);
        return () => view.contentDOM.removeEventListener("keydown", onKey, true);
      }}
    />
  );
}

export default function ReplEditorExample() {
  const calculator = new Calculator();
  return (
    <Repl
      aria-label="Calculator in an editor"
      language="typescript"
      height={220}
      input={(field) => <EditorField field={field} />}
      onSubmit={(code, signal) => calculator.run(code, signal)}
    />
  );
}

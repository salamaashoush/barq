import { Field, FieldError, FieldLabel, Grid } from "@barqjs/arc";
import { CodeEditor } from "@barqjs/arc-code";

import { SNIPPETS } from "../../data/snippets.ts";

const WRAPPED_PYTHON = `from dataclasses import dataclass


@dataclass
class Seat:
    email: str
    role: str = "member"


def billable(seats: list[Seat]) -> int:
    """Count active seats that incur a monthly charge; admins and members are billed while guests remain free."""
    return sum(1 for seat in seats if seat.role != "guest")
`;

export default function CodeEditorStates() {
  return (
    <Grid columns={{ base: 1, cqLg: 2 }} gap={4} align="start">
      <Field>
        <FieldLabel id="code-readonly-label">Read-only</FieldLabel>
        <CodeEditor
          labelledBy="code-readonly-label"
          language="sql"
          defaultValue={SNIPPETS["sql"]}
          readOnly
          wrap
        />
      </Field>
      <Field>
        <FieldLabel id="code-empty-label">Empty, with a placeholder</FieldLabel>
        <CodeEditor
          labelledBy="code-empty-label"
          language="json"
          placeholder={'{ "region": "eu-west-1" }'}
          minHeight={140}
        />
      </Field>
      <Field isInvalid>
        <FieldLabel id="code-invalid-label">Invalid</FieldLabel>
        <CodeEditor
          labelledBy="code-invalid-label"
          describedBy="code-invalid-error"
          invalid
          language="yaml"
          defaultValue={"replicas: three\nregion: eu-west-1\n"}
        />
        <FieldError id="code-invalid-error">replicas must be a number.</FieldError>
      </Field>
      <Field>
        <FieldLabel id="code-wrapped-label">Wrapped, no line numbers, tab size 4</FieldLabel>
        <CodeEditor
          labelledBy="code-wrapped-label"
          language="python"
          lineNumbers={false}
          wrap
          tabSize={4}
          defaultValue={WRAPPED_PYTHON}
        />
      </Field>
    </Grid>
  );
}

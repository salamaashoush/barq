import { createSignal } from "@barqjs/core";
import { PageSkeleton, type PageTemplate, Stack, ToggleGroup, ToggleGroupItem } from "@barqjs/arc";

interface TemplateOption {
  value: PageTemplate;
  label: string;
}

const TEMPLATES: readonly TemplateOption[] = [
  { value: "list", label: "List" },
  { value: "record", label: "Record" },
  { value: "form", label: "Form" },
  { value: "dashboard", label: "Dashboard" },
  { value: "settings", label: "Settings" },
  { value: "review", label: "Review" },
];

export default function Skeletons() {
  const [template, setTemplate] = createSignal<PageTemplate>("list");
  return (
    <Stack gap={4}>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        aria-label="Template"
        value={template()}
        onValueChange={(value: string | string[]) => {
          if (typeof value === "string" && value !== "") setTemplate(value as PageTemplate);
        }}
      >
        {TEMPLATES.map((one) => (
          <ToggleGroupItem value={one.value}>{one.label}</ToggleGroupItem>
        ))}
      </ToggleGroup>
      <PageSkeleton template={template()} />
    </Stack>
  );
}

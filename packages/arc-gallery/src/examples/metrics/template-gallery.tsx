import { createSignal } from "@barqjs/core";
import {
  Button,
  Inline,
  SaveTemplateDialog,
  Stack,
  TemplateGallery,
  type TemplateItem,
  Text,
} from "@barqjs/arc";

const CATEGORIES = [
  { key: "plans", label: "Plans" },
  { key: "letters", label: "Letters" },
  { key: "reports", label: "Reports" },
];

type SketchKind = "lesson" | "unit" | "letter" | "trip" | "report";

interface TemplateSketchProps {
  kind: SketchKind;
}

/** Theme-aware miniature document wireframe that adapts cleanly to light and dark surfaces. */
function TemplateSketch(props: TemplateSketchProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 160 90"
      style={{
        width: "100%",
        height: "100%",
        display: "block",
        background: "var(--sunken, var(--muted))",
      }}
    >
      <rect
        x="14"
        y="9"
        width="132"
        height="72"
        rx="6"
        fill="var(--card)"
        stroke="var(--border)"
        stroke-width="1"
      />
      {props.kind === "lesson" ? (
        <>
          <rect x="24" y="19" width="54" height="6" rx="3" fill="var(--primary)" opacity="0.85" />
          <rect
            x="24"
            y="30"
            width="96"
            height="4"
            rx="2"
            fill="var(--muted-foreground)"
            opacity="0.28"
          />
          <circle cx="27" cy="43" r="3" fill="var(--info, var(--primary))" opacity="0.7" />
          <rect
            x="35"
            y="41"
            width="76"
            height="4"
            rx="2"
            fill="var(--muted-foreground)"
            opacity="0.35"
          />
          <circle cx="27" cy="54" r="3" fill="var(--info, var(--primary))" opacity="0.7" />
          <rect
            x="35"
            y="52"
            width="64"
            height="4"
            rx="2"
            fill="var(--muted-foreground)"
            opacity="0.35"
          />
          <circle cx="27" cy="65" r="3" fill="var(--success, var(--primary))" opacity="0.75" />
          <rect
            x="35"
            y="63"
            width="52"
            height="4"
            rx="2"
            fill="var(--muted-foreground)"
            opacity="0.35"
          />
        </>
      ) : props.kind === "unit" ? (
        <>
          <rect x="24" y="19" width="60" height="6" rx="3" fill="var(--primary)" opacity="0.85" />
          <rect x="24" y="32" width="34" height="38" rx="4" fill="var(--muted)" />
          <rect x="63" y="32" width="34" height="38" rx="4" fill="var(--muted)" />
          <rect x="102" y="32" width="34" height="38" rx="4" fill="var(--muted)" />
          <rect
            x="29"
            y="38"
            width="18"
            height="3.5"
            rx="1.5"
            fill="var(--primary)"
            opacity="0.65"
          />
          <rect
            x="29"
            y="46"
            width="24"
            height="3"
            rx="1.5"
            fill="var(--muted-foreground)"
            opacity="0.35"
          />
          <rect
            x="68"
            y="38"
            width="18"
            height="3.5"
            rx="1.5"
            fill="var(--primary)"
            opacity="0.65"
          />
          <rect
            x="68"
            y="46"
            width="24"
            height="3"
            rx="1.5"
            fill="var(--muted-foreground)"
            opacity="0.35"
          />
          <rect
            x="107"
            y="38"
            width="18"
            height="3.5"
            rx="1.5"
            fill="var(--primary)"
            opacity="0.65"
          />
          <rect
            x="107"
            y="46"
            width="24"
            height="3"
            rx="1.5"
            fill="var(--muted-foreground)"
            opacity="0.35"
          />
        </>
      ) : props.kind === "letter" ? (
        <>
          <rect x="24" y="19" width="36" height="5" rx="2.5" fill="var(--primary)" opacity="0.85" />
          <rect
            x="108"
            y="19"
            width="28"
            height="4"
            rx="2"
            fill="var(--muted-foreground)"
            opacity="0.3"
          />
          <line x1="24" y1="29" x2="136" y2="29" stroke="var(--border)" stroke-width="1" />
          <rect
            x="24"
            y="36"
            width="104"
            height="4"
            rx="2"
            fill="var(--muted-foreground)"
            opacity="0.35"
          />
          <rect
            x="24"
            y="45"
            width="96"
            height="4"
            rx="2"
            fill="var(--muted-foreground)"
            opacity="0.35"
          />
          <rect
            x="24"
            y="54"
            width="74"
            height="4"
            rx="2"
            fill="var(--muted-foreground)"
            opacity="0.28"
          />
          <rect x="24" y="66" width="32" height="4" rx="2" fill="var(--primary)" opacity="0.55" />
        </>
      ) : props.kind === "trip" ? (
        <>
          <rect
            x="24"
            y="18"
            width="52"
            height="5.5"
            rx="2.5"
            fill="var(--primary)"
            opacity="0.85"
          />
          <rect x="24" y="29" width="52" height="16" rx="3" fill="var(--muted)" />
          <rect x="82" y="29" width="54" height="16" rx="3" fill="var(--muted)" />
          <line
            x1="24"
            y1="52"
            x2="136"
            y2="52"
            stroke="var(--border)"
            stroke-width="1"
            stroke-dasharray="3 2"
          />
          <rect
            x="24"
            y="59"
            width="44"
            height="4"
            rx="2"
            fill="var(--muted-foreground)"
            opacity="0.35"
          />
          <rect
            x="24"
            y="68"
            width="72"
            height="4"
            rx="2"
            fill="var(--muted-foreground)"
            opacity="0.25"
          />
          <rect x="108" y="61" width="28" height="10" rx="3" fill="var(--primary)" opacity="0.2" />
        </>
      ) : (
        <>
          <rect
            x="24"
            y="18"
            width="64"
            height="5.5"
            rx="2.5"
            fill="var(--primary)"
            opacity="0.85"
          />
          <rect
            x="24"
            y="31"
            width="30"
            height="4"
            rx="2"
            fill="var(--muted-foreground)"
            opacity="0.4"
          />
          <rect x="60" y="31" width="76" height="4" rx="2" fill="var(--muted)" />
          <rect
            x="60"
            y="31"
            width="62"
            height="4"
            rx="2"
            fill="var(--success, var(--primary))"
            opacity="0.75"
          />
          <rect
            x="24"
            y="42"
            width="30"
            height="4"
            rx="2"
            fill="var(--muted-foreground)"
            opacity="0.4"
          />
          <rect x="60" y="42" width="76" height="4" rx="2" fill="var(--muted)" />
          <rect
            x="60"
            y="42"
            width="48"
            height="4"
            rx="2"
            fill="var(--info, var(--primary))"
            opacity="0.75"
          />
          <rect
            x="24"
            y="53"
            width="30"
            height="4"
            rx="2"
            fill="var(--muted-foreground)"
            opacity="0.4"
          />
          <rect x="60" y="53" width="76" height="4" rx="2" fill="var(--muted)" />
          <rect
            x="60"
            y="53"
            width="68"
            height="4"
            rx="2"
            fill="var(--warning, var(--primary))"
            opacity="0.8"
          />
          <rect
            x="24"
            y="65"
            width="96"
            height="4"
            rx="2"
            fill="var(--muted-foreground)"
            opacity="0.28"
          />
        </>
      )}
    </svg>
  );
}

function createTemplates(): readonly TemplateItem[] {
  return [
    {
      key: "lesson",
      name: "Lesson plan",
      description: "Aims, steps, resources and a check for understanding.",
      category: "plans",
      thumbnail: <TemplateSketch kind="lesson" />,
      preview: <TemplateSketch kind="lesson" />,
    },
    {
      key: "unit",
      name: "Unit overview",
      description: "Six weeks at a glance with the big questions.",
      category: "plans",
      thumbnail: <TemplateSketch kind="unit" />,
      preview: <TemplateSketch kind="unit" />,
    },
    {
      key: "letter",
      name: "Letter home",
      description: "A short note to families, signed by the class teacher.",
      category: "letters",
      thumbnail: <TemplateSketch kind="letter" />,
      preview: <TemplateSketch kind="letter" />,
    },
    {
      key: "trip",
      name: "Trip consent",
      description: "Where, when, cost and a slip to return.",
      category: "letters",
      thumbnail: <TemplateSketch kind="trip" />,
      preview: <TemplateSketch kind="trip" />,
    },
    {
      key: "report",
      name: "End of term report",
      description: "A paragraph per subject and next steps.",
      category: "reports",
      thumbnail: <TemplateSketch kind="report" />,
      preview: <TemplateSketch kind="report" />,
    },
  ];
}

export default function TemplateGalleryExample() {
  const [started, setStarted] = createSignal("Nothing started yet.");
  const templates = createTemplates();
  return (
    <Stack gap={4}>
      <TemplateGallery
        label="Templates"
        blank
        defaultSelected="lesson"
        categories={CATEGORIES}
        templates={templates}
        onStart={(template) =>
          setStarted(
            template === null ? "Started a blank document." : `Started from ${template.name}.`,
          )
        }
      />
      <Inline gap={3}>
        <Text size="sm" color="muted">
          {started()}
        </Text>
        <SaveTemplateDialog
          trigger={
            <Button variant="outline" size="sm">
              Save this as a template
            </Button>
          }
          defaultName="Science week letter"
          categories={CATEGORIES}
          onSave={(details) => {
            setStarted(`Saved "${details.name}" as a template.`);
          }}
        />
      </Inline>
    </Stack>
  );
}

import type { GroupCatalog } from "../../gallery/types.ts";

export const catalog: GroupCatalog = {
  slug: "patterns",
  title: "Product patterns",
  description:
    "Cross-product workflows extracted from real apps: onboarding checklists, triage queues, media focal grids, conflict resolution, QR & security settings, docs, pricing, schedules, rubrics, assertions, and Monaco themes.",
  examples: [
    {
      id: "onboarding-triage",
      title: "Setup guide, triage & DNS",
      description:
        "Workspace onboarding checklist with expandable snippets, severity-sorted AttentionList, and copyable DnsRecords verification table.",
      covers: ["SetupGuide", "AttentionList", "DnsRecords"],
    },
    {
      id: "media-focus",
      title: "Focus picker, media grid & scaled preview",
      description:
        "Image focal-point selector paired with a Shift-selectable MediaGrid and live ScaledPreview card.",
      covers: ["FocusPicker", "MediaGrid", "ScaledPreview"],
    },
    {
      id: "collab-conflict",
      title: "Editing hold & version compare",
      description:
        "Collaborative lock banner with confirmed take-over and side-by-side VersionCompare conflict modal.",
      covers: ["EditingHold", "VersionCompare"],
    },
    {
      id: "security-qr",
      title: "QR verification, passkeys, 2FA & approval review",
      description:
        "Zero-dependency SVG QR encoder with scan states, PasskeyManager, TwoFactorSetup, and structured ApprovalReview.",
      covers: [
        "QrCode",
        "QrVerificationCard",
        "PasskeyManager",
        "TwoFactorSetup",
        "ApprovalReview",
      ],
    },
    {
      id: "wallet",
      title: "Wallet connect, accounts & signing",
      description:
        "ProviderPicker connecting a wallet with a failure and another to use, a vault listing its accounts to choose or add one, a phone app pairing by a code while the picker waits, an account picker over AccountCard and AccountAvatar, and requestApproval signing a transaction.",
      covers: ["ProviderPicker", "AccountCard", "AccountAvatar", "requestApproval"],
    },
    {
      id: "docs-billing",
      title: "Docs layout & pricing plans",
      description:
        "Three-column DocsLayout with CopyPageActions and PrevNextNav, plus monthly/annual PricingPlans and PlanComparison.",
      covers: ["DocsLayout", "CopyPageActions", "PrevNextNav", "PricingPlans", "PlanComparison"],
    },
    {
      id: "schedule-learning",
      title: "Schedules, rubrics, course outline, assertions & chat tools",
      description:
        "MonthCalendarGrid, WeekScheduleGrid, interactive Rubric grading, CourseContents outline, AssertionList, ScheduleSendPopover, and PinnedMessagesPanel.",
      covers: [
        "MonthCalendarGrid",
        "WeekScheduleGrid",
        "Rubric",
        "CourseContents",
        "AssertionList",
        "ScheduleSendPopover",
        "PinnedMessagesPanel",
      ],
    },
    {
      id: "ci-ops-activity",
      title: "CI pipelines, stack traces, env vars, hashes & chat activity",
      description:
        "Patterns extracted from RunForge, Temps, Midnight Explorer, and Slack Clone: HashDisplay, KeyValueEditor (.env paste), PipelineSteps, StackTrace, ScheduledMessagesPanel, and MentionsFeed.",
      covers: [
        "HashDisplay",
        "KeyValueEditor",
        "PipelineSteps",
        "StackTrace",
        "ScheduledMessagesPanel",
        "MentionsFeed",
      ],
    },
    {
      id: "monaco-themes",
      title: "Monaco themes & clean bracket guides",
      description:
        "Interactive Monaco theme switcher across 16 built-in themes with subtle inlay hints and no yellow horizontal bracket underline.",
      covers: ["MonacoEditor", "MONACO_THEMES"],
    },
    {
      id: "monaco-language",
      title: "A language for Monaco",
      description:
        "A language described by its words and punctuation, the same description CodeMirror takes, beside the TOML Monaco does not ship: each file's language and its name come from its ending, and the editor's commands are in the palette with their keys.",
      covers: ["defineMonacoLanguage", "editorCommands", "languageOfPath", "languageLabel"],
    },
    {
      id: "monaco-coverage",
      title: "Test coverage in the gutter",
      description:
        "The lines a test run covered, partly covered and missed, as bars in the editor's gutter in the theme's success, warning and danger colours, shown and hidden with the run.",
      covers: ["MonacoEditor", "EditorCoverage"],
    },
  ],
};

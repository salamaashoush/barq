import {
  Button,
  CopyPageActions,
  DocsLayout,
  Heading,
  type NavGroup,
  PlanComparison,
  PricingPlans,
  Prose,
  SideNav,
  Stack,
  TableOfContents,
  Text,
  type TocItem,
} from "@barqjs/arc";

const DOCS_NAV: readonly NavGroup[] = [
  {
    label: "Getting started",
    items: [
      { label: "Quickstart from CLI", to: "/patterns", hash: "cli" },
      { label: "Deploying monitors", to: "/patterns", hash: "docs-billing", isActive: true },
      { label: "Private runners", to: "/patterns", hash: "private-runners" },
    ],
  },
  {
    label: "Alerting",
    items: [
      { label: "Escalation policies", to: "/patterns", hash: "escalation" },
      { label: "Status pages", to: "/patterns", hash: "status-pages" },
    ],
  },
];

const DOCS_TOC: readonly TocItem[] = [
  { id: "docs-regions", label: "Regions & runners" },
  {
    id: "docs-ci",
    label: "CI deployment",
    items: [{ id: "docs-preview", label: "Preview gates" }],
  },
  { id: "docs-alerts", label: "Alert routing" },
];

export default function DocsBillingDemo() {
  return (
    <Stack gap={8}>
      <DocsLayout
        sticky={false}
        sidebar={<SideNav aria-label="Documentation" collapse="never" navigation={DOCS_NAV} />}
        toc={<TableOfContents activeId="docs-regions" items={DOCS_TOC} />}
        header={
          <Stack gap={1}>
            <Heading level={2}>Deploying Synthetic Monitors</Heading>
            <Text size="sm" color="muted">
              Run checks from 14 regions or self-hosted private runners with zero lock-in.
            </Text>
          </Stack>
        }
        actions={
          <CopyPageActions
            markdown="# Deploying Synthetic Monitors\n\nRun `ferricheck deploy` from CI."
            markdownHref="#markdown"
          />
        }
        previous={{ title: "Quickstart from CLI", href: "#cli" }}
        next={{ title: "Alert Escalation Policies", href: "#escalation" }}
      >
        <Prose>
          <h3 id="docs-regions">Regions &amp; runners</h3>
          <p>
            Define HTTP, Playwright browser, and DNS checks in version control alongside your
            application code so pull requests validate staging before production deploy.
          </p>
          <h3 id="docs-ci">CI deployment</h3>
          <p>
            Publish check definitions from GitHub Actions or any CI pipeline with a scoped deploy
            token and automatic rollback on syntax errors.
          </p>
          <h4 id="docs-preview">Preview gates</h4>
          <p>
            Run smoke suites against ephemeral preview URLs and report pass/fail status straight to
            the pull request.
          </p>
          <h3 id="docs-alerts">Alert routing</h3>
          <p>
            Route failures to PagerDuty, Slack, or Opsgenie with per-service retry thresholds so
            transient blips never page on-call engineers.
          </p>
        </Prose>
      </DocsLayout>

      <PricingPlans
        annualBadge="Save 20%"
        plans={[
          {
            id: "free",
            name: "Free",
            description: "For side projects and first monitors.",
            monthlyPrice: "$0",
            annualPrice: "$0",
            unit: "/ month",
            features: ["25 HTTP checks", "100 browser minutes", "7 days history"],
            cta: (
              <Button variant="outline" style={{ width: "100%" }}>
                Start free
              </Button>
            ),
          },
          {
            id: "pro",
            name: "Pro",
            description: "For production services and on-call teams.",
            monthlyPrice: "$39",
            annualPrice: "$31",
            unit: "/ month",
            badge: "Popular",
            highlighted: true,
            features: ["250 checks", "2,000 browser minutes", "90 days history", "Status pages"],
            cta: <Button style={{ width: "100%" }}>Start 14-day trial</Button>,
          },
          {
            id: "team",
            name: "Team",
            description: "For multi-service orgs with SSO and private runners.",
            monthlyPrice: "$129",
            annualPrice: "$103",
            unit: "/ month",
            features: [
              "Unlimited checks",
              "SAML SSO & SCIM",
              "Private runners",
              "Audit log export",
            ],
            cta: (
              <Button variant="outline" style={{ width: "100%" }}>
                Contact sales
              </Button>
            ),
          },
        ]}
      />

      <PlanComparison
        plans={[
          { id: "free", label: "Free" },
          { id: "pro", label: "Pro" },
          { id: "team", label: "Team" },
        ]}
        groups={[
          {
            id: "monitoring",
            title: "Monitoring",
            features: [
              {
                id: "checks",
                label: "Active checks",
                values: { free: "25", pro: "250", team: "Unlimited" },
              },
              {
                id: "browser",
                label: "Browser scripts",
                values: { free: true, pro: true, team: true },
              },
              {
                id: "runners",
                label: "Private runners",
                values: { free: false, pro: false, team: true },
              },
            ],
          },
          {
            id: "security",
            title: "Security & compliance",
            features: [
              {
                id: "sso",
                label: "SAML SSO / OIDC",
                values: { free: false, pro: false, team: true },
              },
              {
                id: "audit",
                label: "Audit log retention",
                values: { free: "7d", pro: "90d", team: "365d" },
              },
            ],
          },
        ]}
      />
    </Stack>
  );
}

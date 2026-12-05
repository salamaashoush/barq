export type CodeLanguage = 'tsx' | 'ts' | 'css' | 'bash' | 'json' | 'rust';

export interface InstallMethod {
  id: string;
  label: string;
  command: string;
  note: string;
}

export interface TerminalLine {
  text: string;
  tone?: 'muted' | 'success' | 'accent' | 'info';
}

export interface HeroCodeTab {
  id: string;
  label: string;
  filename: string;
  language: CodeLanguage;
  code: string;
  terminalCmd: string;
  terminalLines: TerminalLine[];
}

export interface ProofStat {
  value: string;
  unit: string;
  label: string;
  detail: string;
}

export interface PillarTab {
  id: string;
  eyebrow: string;
  label: string;
  title: string;
  description: string;
  bullets: string[];
  docHref: string;
  docLabel: string;
  filename: string;
  language: CodeLanguage;
  code: string;
  outputLabel: string;
  outputLines: TerminalLine[];
}

export interface DiagnosticCase {
  code: string;
  level: 'error' | 'warning';
  category: string;
  title: string;
  filename: string;
  line: number;
  column: number;
  badCode: string;
  fixedCode: string;
  message: string;
  fixSummary: string;
  autoFixable: boolean;
}

export interface DesignTier {
  id: string;
  tier: string;
  pkg: string;
  title: string;
  metric: string;
  description: string;
  highlights: string[];
  actionLabel: string;
  actionKind: 'static' | 'doc';
  actionHref: string;
}

export interface ArcSubpackage {
  name: string;
  summary: string;
}

export interface ArchLayer {
  step: string;
  title: string;
  subtitle: string;
  accent: 'amber' | 'cobalt' | 'emerald' | 'slate';
  items: { name: string; detail: string }[];
}

export interface BenchmarkRow {
  label: string;
  metric: string;
  barq: number;
  solid2: number;
  solid19?: number;
  unit: string;
  better: 'higher' | 'lower';
  note: string;
}

export interface EcosystemFamily {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  docHref: string;
  packages: { name: string; role: string }[];
}

export const INSTALL_METHODS: InstallMethod[] = [
  {
    id: 'bun',
    label: 'bun',
    command: 'bun create barq my-app',
    note: 'Scaffolds full-stack (SSR + API + server functions), spa, or minimal Vite templates.',
  },
  {
    id: 'npm',
    label: 'npm',
    command: 'npm create barq@latest my-app',
    note: 'Interactive Vite setup with optional `@barqjs/ui` add-on, Vitest, and an initial git commit.',
  },
  {
    id: 'pnpm',
    label: 'pnpm',
    command: 'pnpm create barq my-app',
    note: 'Pre-wired with Rust compiler bindings, file routes, `barqDiagnostics()`, and `barq check`.',
  },
];

export const HERO_CODE_TABS: HeroCodeTab[] = [
  {
    id: 'signals',
    label: 'Signals & JSX',
    filename: 'src/Counter.tsx',
    language: 'tsx',
    code: `import { createSignal } from "@barqjs/core";

export function Counter({ step = 1 }: { step?: number }) {
  const [count, setCount] = createSignal(0);

  return (
    <button type="button" onClick={() => setCount((n) => n + step)}>
      clicked {count} times
    </button>
  );
}`,
    terminalCmd: 'barq check src/Counter.tsx',
    terminalLines: [
      { text: '→ cloned <button> template · 0 virtual DOM nodes', tone: 'accent' },
      { text: '→ destructured props kept live via readProp / withDefault', tone: 'info' },
      { text: '✓ 1 text-node insert · 0 diagnostics', tone: 'success' },
    ],
  },
  {
    id: 'css',
    label: 'Atomic CSS',
    filename: 'src/Card.tsx',
    language: 'tsx',
    code: `import type { ParentProps } from "@barqjs/core";
import { css } from "@barqjs/css";

const card = css\`
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--border);

  &:hover {
    border-color: var(--accent);
  }
\`;

export function Card({ children }: ParentProps) {
  return <article class={card}>{children}</article>;
}`,
    terminalCmd: 'barq check src/Card.tsx && vite build',
    terminalLines: [
      { text: '→ extracted 2 scoped rules (.b… & .b…:hover) into CSS asset', tone: 'accent' },
      { text: '→ class={card} folded straight into the static <article> template', tone: 'info' },
      { text: '✓ 0 B style runtime shipped to browser', tone: 'success' },
    ],
  },
  {
    id: 'server',
    label: 'Server Fns',
    filename: 'src/invoices.server.ts',
    language: 'ts',
    code: `import { createServerFn } from "@barqjs/start";
import { db } from "./db.server";

export const createInvoice = createServerFn({ method: "POST" })
  .validator((input: { customerId: string; total: number }) => input)
  .handler(async ({ data }) => {
    const row = await db.invoices.insert(data);
    return { id: row.id, createdAt: new Date() };
  });

// Client receives a typed RPC stub; db.server never enters browser chunks.`,
    terminalCmd: 'vite build',
    terminalLines: [
      { text: '→ client bundle replaced module with typed RPC stub', tone: 'accent' },
      { text: '→ origin check + x-barq-fn guard + safe error masking on', tone: 'info' },
      { text: '✓ BARQ012 boundary verified · 0 server imports leaked', tone: 'success' },
    ],
  },
  {
    id: 'arc',
    label: 'Arc UI',
    filename: 'src/routes/dashboard.tsx',
    language: 'tsx',
    code: `import { AppShell, DataTable, PageHeader, StatCard } from "@barqjs/arc";
import { Badge, Button } from "@barqjs/ui";

export function Dashboard({ metrics, rows }: DashboardProps) {
  return (
    <AppShell navigation={NAV_GROUPS} header={<strong>Billing</strong>}>
      <PageHeader heading="Invoices" actions={<Button>New invoice</Button>} />
      <StatCard label="MRR" value={metrics.mrr} aside={<Badge>+18%</Badge>} />
      <DataTable
        label="Invoices"
        data={rows}
        columns={INVOICE_COLUMNS}
        getRowId={(row) => row.id}
      />
    </AppShell>
  );
}`,
    terminalCmd: 'bunx @barqjs/ui-cli add button badge && bun run build',
    terminalLines: [
      { text: '→ @barqjs/aria keyboard + focus + RTL behavior wired', tone: 'accent' },
      { text: '→ SSR-ready styles compiled across 24 colour themes', tone: 'info' },
      { text: '✓ 66 UI primitives + 173 Arc components ready', tone: 'success' },
    ],
  },
];

export const PROOF_STATS: ProofStat[] = [
  {
    value: '20,798',
    unit: 'renders/s',
    label: 'SSR renderToString',
    detail: '100-card storefront · 1.62× Solid 2.0',
  },
  {
    value: '15,158',
    unit: 'renders/s',
    label: 'Streaming SSR',
    detail: 'renderToStream with boundary timeouts',
  },
  {
    value: '32',
    unit: 'active codes',
    label: 'Compiler diagnostics',
    detail: 'BARQ001–BARQ035 with --fix & JSON',
  },
  {
    value: '66',
    unit: 'components',
    label: '@barqjs/ui primitives',
    detail: '24 themes · 8 styles · copy or import',
  },
  {
    value: '173',
    unit: 'components',
    label: '@barqjs/arc system',
    detail: 'Plus 7 split domain packages',
  },
  {
    value: '42',
    unit: 'npm packages',
    label: 'One cohesive stack',
    detail: '35 framework & UI + 7 native compiler bindings',
  },
];

export const PILLAR_TABS: PillarTab[] = [
  {
    id: 'compiler',
    eyebrow: '01 · Rust Oxc Compiler & Signals',
    label: 'Compiler & Signals',
    title: 'Components run once. Only changed DOM nodes update.',
    description:
      'Barq pairs @solidjs/signals with a native Rust compiler built on Oxc. JSX compiles directly to cloned HTML templates and fused render effects — with live destructured props, no hook rules, and no dependency arrays.',
    bullets: [
      'Destructure props freely (`{ name, tone = "warm", ...rest }`) — the compiler rewrites every read to stay reactive.',
      'Fuses element attribute, class, and property bindings into a single render effect per template.',
      'Ships both `@barqjs/vite` and `@barqjs/rsbuild` plugins using the exact same Rust compiler core.',
    ],
    docHref: '/compiler/how-it-works',
    docLabel: 'How the compiler works',
    filename: 'src/Greeting.tsx',
    language: 'tsx',
    code: `import { createMemo } from "@barqjs/core";

export function Greeting({ name, tone = "amber", ...rest }: GreetingProps) {
  const shout = createMemo(() => name.toUpperCase());

  return (
    <p data-tone={tone} {...rest}>
      Hello, {shout}
    </p>
  );
}`,
    outputLabel: 'Compiled DOM output (real compiler output)',
    outputLines: [
      { text: 'const _tmpl$1 = /* @__PURE__ */ _$template(`<p>Hello, </p>`);', tone: 'accent' },
      { text: 'const _prop$2 = _$withDefault(_props$1, "tone", () => "amber");', tone: 'muted' },
      { text: 'const rest = _$omit(_props$1, "name", "tone");', tone: 'info' },
      { text: '_$spread(_el$1, () => ({ "data-tone": _prop$2(), ..._$elementProps(rest) }));', tone: 'info' },
      { text: '_$insert(_el$1, shout);', tone: 'success' },
    ],
  },
  {
    id: 'css',
    eyebrow: '02 · Zero-Runtime Scoped & Atomic CSS',
    label: 'Zero-Runtime CSS',
    title: 'Write nested CSS beside components. Ship zero style JS.',
    description:
      '`css`, `keyframes`, `globalCss`, and `atoms` from `@barqjs/css` compile during the same Rust pass as JSX. Calls fold into static class strings and emit deterministic CSS cascade order in dev and production.',
    bullets: [
      'Deterministic atomic ordering in `atoms()` eliminates dev-vs-prod specificity drift.',
      'Compile-time validation (`BARQ014`–`BARQ017`, `BARQ032`, `BARQ033`) catches invalid syntax and cascade traps.',
      'Supports CSS custom properties, `@media`, `@container`, pseudo-selectors, and `@layer` themes.',
    ],
    docHref: '/guide/styling-and-css',
    docLabel: 'Read the styling guide',
    filename: 'src/Button.tsx',
    language: 'tsx',
    code: `import { css } from "@barqjs/css";

const primaryBtn = css\`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-radius: 8px;
  background: var(--bq-accent);
  color: #0b0f1a;

  &:hover { filter: brightness(1.06); }
\`;

export const Action = (props: { label: string }) => (
  <button type="button" class={primaryBtn}>{props.label}</button>
);`,
    outputLabel: 'Extracted stylesheet + folded template',
    outputLines: [
      { text: '/* emitted to CSS asset — class folded into _$template */', tone: 'muted' },
      { text: '.baladyn4{display:inline-flex;align-items:center;gap:8px;...}', tone: 'accent' },
      { text: '.baladyn4:hover{filter:brightness(1.06)}', tone: 'info' },
      { text: '✓ strictCss verified · 0 runtime fallbacks', tone: 'success' },
    ],
  },
  {
    id: 'fullstack',
    eyebrow: '03 · Typed Router & Start',
    label: 'Router & Start',
    title: 'File routes, streaming SSR, and typed RPC in one build.',
    description:
      '`@barqjs/router`, `@barqjs/server`, and `@barqjs/start` give you end-to-end typed params, loaders, streaming `Loading` boundaries with per-boundary timeouts, server functions, middleware, cookies, and static prerendering.',
    bullets: [
      '`BARQ013` checks literal `<Link to="...">` targets against your generated file route tree at build time.',
      'Streaming SSR swaps failed boundaries inline via `Errored` and falls back gracefully on hydration mismatch.',
      'Safe defaults: production error masking (`markSafeError`), origin checks, and `x-barq-fn` CSRF protection.',
    ],
    docHref: '/guide/full-stack-and-start',
    docLabel: 'Explore full-stack & Start',
    filename: 'src/routes/projects.$id.tsx',
    language: 'tsx',
    code: `import { createFileRoute } from "@barqjs/router";
import { getProject } from "../projects.server";

export const Route = createFileRoute("/projects/$id")({
  loader: ({ params }) => getProject({ data: { id: params.id } }),
  component: ProjectPage,
});

function ProjectPage() {
  const project = Route.useLoaderData();
  return <h1>{project().name}</h1>;
}`,
    outputLabel: 'Single Vite or Rsbuild full-stack output',
    outputLines: [
      { text: '→ route tree typed: /projects/$id → params: { id: string }', tone: 'accent' },
      { text: '→ SSR stream shell flushed in <1 ms with hydration seed', tone: 'info' },
      { text: '✓ client + server + prerendered routes built in one pass', tone: 'success' },
    ],
  },
  {
    id: 'design',
    eyebrow: '04 · 3-Tier Accessible Design Stack',
    label: 'Design System',
    title: 'Headless ARIA to 173 product components, built on signals.',
    description:
      'One layered stack built natively on fine-grained signals: headless WAI-ARIA behaviors (`@barqjs/aria`), 66 styled shadcn-compatible components (`@barqjs/ui`), and 173 product patterns (`@barqjs/arc`).',
    bullets: [
      'Copy components into your repo with `barq-ui add` or import directly from `@barqjs/ui` and `@barqjs/arc`.',
      '24 built-in colour themes, 8 component styles, RTL/direction support, and SSR-safe portals.',
      '7 split domain packages: charts, AI chat, CodeMirror, Lexical, Monaco, terminal, and IDE workbench.',
    ],
    docHref: '/guide/design-system',
    docLabel: 'Explore the design system',
    filename: 'src/SettingsModal.tsx',
    language: 'tsx',
    code: `import { ApiKeyManager, type ApiKey } from "@barqjs/arc";
import { Button, Dialog, DialogContent, DialogTrigger } from "@barqjs/ui";

export function SettingsModal(props: {
  keys: readonly ApiKey[];
  onRevoke: (key: ApiKey) => void;
}) {
  return (
    <Dialog>
      <DialogTrigger>
        <Button variant="outline">Manage API keys</Button>
      </DialogTrigger>
      <DialogContent>
        <ApiKeyManager keys={props.keys} onRevoke={props.onRevoke} />
      </DialogContent>
    </Dialog>
  );
}`,
    outputLabel: 'Accessibility & SSR checks',
    outputLines: [
      { text: '→ trigger slot, focus trap, Escape dismissal & ARIA wired', tone: 'accent' },
      { text: '→ zero-runtime theme CSS compiled for light & dark mode', tone: 'info' },
      { text: '✓ passes @barqjs/testing a11y + SSR hydration checks', tone: 'success' },
    ],
  },
];

export const DIAGNOSTIC_CASES: DiagnosticCase[] = [
  {
    code: 'BARQ001',
    level: 'warning',
    category: 'Reactivity',
    title: 'Accessor used as a value without calling it',
    filename: 'src/Total.tsx',
    line: 5,
    column: 42,
    badCode: `import { createSignal } from "@barqjs/core";

const [count] = createSignal(0);

export const Total = () => <p>{\`total: \${count}\`}</p>;`,
    fixedCode: `import { createSignal } from "@barqjs/core";

const [count] = createSignal(0);

export const Total = () => <p>{\`total: \${count()}\`}</p>;`,
    message:
      '`count` is an accessor, and here the function itself is used as the value. In a string it prints its own source text and in arithmetic it gives `NaN`. Call it: `count()`.',
    fixSummary: 'Replace `count` with `count()` (auto-fixable with `barq check --fix`)',
    autoFixable: true,
  },
  {
    code: 'BARQ012',
    level: 'error',
    category: 'Server Boundary',
    title: 'Mixed server function & client exports in one module',
    filename: 'src/TodoList.tsx',
    line: 7,
    column: 17,
    badCode: `import { createServerFn } from "@barqjs/start";

export const saveTodo = createServerFn({ method: "POST" })
  .handler(async () => ({ saved: true }));

// Error: browser bundle replaces this module with RPC stubs!
export function TodoList() {
  return <button onClick={() => saveTodo()}>Save</button>;
}`,
    fixedCode: `// todos.server.ts — every export is a server function
import { createServerFn } from "@barqjs/start";

export const saveTodo = createServerFn({ method: "POST" })
  .handler(async () => ({ saved: true }));

// TodoList.tsx — imports only the typed RPC stub
import { saveTodo } from "./todos.server";

export function TodoList() {
  return <button onClick={() => saveTodo()}>Save</button>;
}`,
    message:
      'This module exports a server function and also `TodoList`. The browser build replaces a module that exports server functions with request stubs, so it cannot keep anything else the module exports.',
    fixSummary: 'Move server functions into `todos.server.ts` so client bundles stay clean',
    autoFixable: false,
  },
  {
    code: 'BARQ013',
    level: 'warning',
    category: 'Typed Routing',
    title: '<Link to> path matches no file route',
    filename: 'src/Nav.tsx',
    line: 4,
    column: 32,
    badCode: `import { Link } from "@barqjs/router";

// Routes in project: /, /users, /users/$id
export const Nav = () => <Link to="/user/7">Profile</Link>;`,
    fixedCode: `import { Link } from "@barqjs/router";

export const Nav = () => (
  <Link to="/users/$id" params={{ id: "7" }}>
    Profile
  </Link>
);`,
    message:
      '`to="/user/7"` matches none of this project\'s routes, so following this link shows the not-found page. Correct the path, or add a route for it.',
    fixSummary: 'Update to `/users/7` or typed `/users/$id` with `params`',
    autoFixable: false,
  },
  {
    code: 'BARQ014',
    level: 'error',
    category: 'Compiled CSS',
    title: 'Invalid CSS or preprocessor syntax inside css``',
    filename: 'src/Card.tsx',
    line: 3,
    column: 21,
    badCode: `import { css } from "@barqjs/css";

export const card = css\`
  $brand: #d97706;
  color: $brand;
\`;`,
    fixedCode: `import { css } from "@barqjs/css";

export const card = css\`
  --brand: #d97706;
  color: var(--brand);
\`;`,
    message:
      'This CSS could not be compiled. A Sass variable (`$name: value`) is preprocessor syntax, and `@barqjs/css` compiles plain CSS only. Use a CSS custom property: `--brand` and `var(--brand)`.',
    fixSummary: 'Rewrite `$brand` as `--brand` / `var(--brand)` for zero-runtime extraction',
    autoFixable: false,
  },
  {
    code: 'BARQ020',
    level: 'warning',
    category: 'Store Reactivity',
    title: 'Store destructured into stale snapshots in component body',
    filename: 'src/Badge.tsx',
    line: 6,
    column: 9,
    badCode: `import { createStore } from "@barqjs/core";

const [cart, setCart] = createStore({ count: 0, owner: "salama" });

export function Badge() {
  const { count, owner } = cart;
  return <p>{owner}: {count}</p>;
}`,
    fixedCode: `import { createStore } from "@barqjs/core";

const [cart, setCart] = createStore({ count: 0, owner: "salama" });

export function Badge() {
  return <p>{cart.owner}: {cart.count}</p>;
}`,
    message:
      '`Badge` takes the store `cart` apart in its body, so each name holds the value its property had when the body ran. Read the property inside JSX (`cart.count`) so updates stay tracked.',
    fixSummary: 'Read `cart.owner` and `cart.count` directly inside tracked JSX',
    autoFixable: false,
  },
  {
    code: 'BARQ026',
    level: 'error',
    category: 'Hydration Safety',
    title: 'Invalid HTML nesting that causes hydration mismatches',
    filename: 'src/Notice.tsx',
    line: 4,
    column: 5,
    badCode: `export const Notice = ({ tracking }: { tracking: string }) => (
  <p>
    Your order shipped.
    <div class="details">{tracking}</div>
  </p>
);`,
    fixedCode: `export const Notice = ({ tracking }: { tracking: string }) => (
  <div>
    <p>Your order shipped.</p>
    <div class="details">{tracking}</div>
  </div>
);`,
    message:
      '`<div>` cannot be inside a `<p>`: the browser\'s HTML parser closes the paragraph at `<div>`, producing a DOM tree that does not match the JSX and causing an SSR hydration mismatch.',
    fixSummary: 'Replace outer `<p>` with `<div>` so server HTML matches client hydration',
    autoFixable: false,
  },
];

export const DESIGN_TIERS: DesignTier[] = [
  {
    id: 'aria',
    tier: 'Tier 1 · Headless',
    pkg: '@barqjs/aria',
    title: 'WAI-ARIA primitives on signals',
    metric: 'Zero CSS',
    description:
      'Accessible keyboard navigation, focus traps, roving tabindex, press/hover interactions, portals, overlays, and RTL direction built natively on fine-grained signals.',
    highlights: [
      'Screen-reader announcements & ARIA attributes',
      'Full keyboard + pointer + touch normalization',
      'SSR-safe ID generation & hydration-safe portals',
    ],
    actionLabel: 'Read Design System Guide',
    actionKind: 'doc',
    actionHref: '/guide/design-system',
  },
  {
    id: 'ui',
    tier: 'Tier 2 · Base UI',
    pkg: '@barqjs/ui',
    title: '66 shadcn-compatible components',
    metric: '66 components',
    description:
      'Styled, accessible base components compiled with zero-runtime `@barqjs/css`. Copy components directly into your codebase with `barq-ui add` or import as a package.',
    highlights: [
      'Dialogs, drawers, comboboxes, calendars, data fields, menus',
      '24 curated colour themes + interactive theme builder',
      'Tree-shakeable per-component exports & strict CSS checks',
    ],
    actionLabel: 'Open Live UI Gallery',
    actionKind: 'static',
    actionHref: '/ui/',
  },
  {
    id: 'arc',
    tier: 'Tier 3 · Product UI',
    pkg: '@barqjs/arc',
    title: '173 product components & 7 domain kits',
    metric: '173 components',
    description:
      'Application-level patterns built on `@barqjs/ui`: `AppShell`, `DataTable`, `DataGrid`, command bars, auth flows, settings, `ApiKeyManager`, and specialized domain packages.',
    highlights: [
      'Built directly on `@barqjs/ui` tokens and dark/light themes',
      'Split domain packages keep your core app bundle lean',
      'Plus `@barqjs/diagram` (Excalidraw-compatible whiteboard)',
    ],
    actionLabel: 'Open Live Arc Gallery',
    actionKind: 'static',
    actionHref: '/arc/',
  },
];

export const ARC_SUBPACKAGES: ArcSubpackage[] = [
  {
    name: '@barqjs/arc-charts',
    summary: 'Accessible TanStack Charts (combo, donut, funnel, gauge, heatmap, scatter)',
  },
  {
    name: '@barqjs/arc-chat',
    summary: 'AI chat, threads, streaming responses, composer, calls & emoji picker',
  },
  {
    name: '@barqjs/arc-code',
    summary: 'CodeMirror 6 editors, diffs, syntax tabs, transcripts & LSP worker client',
  },
  {
    name: '@barqjs/arc-editor',
    summary: 'Lexical rich-text & block editor, DOCX import, and Yjs collaboration',
  },
  {
    name: '@barqjs/arc-monaco',
    summary: 'Monaco editor, side-by-side diff viewer, Arc theme sync & LSP bridge',
  },
  {
    name: '@barqjs/arc-terminal',
    summary: 'Terminal emulator, virtual POSIX shell, and browser VM integration',
  },
  {
    name: '@barqjs/arc-wallet',
    summary: 'Wallet UI: connect dialog, account menu, amounts & a themed island',
  },
  {
    name: '@barqjs/arc-workbench',
    summary: 'IDE chrome: Workbench, REPL, FileExplorer, ProblemsPanel & StatusBar',
  },
  {
    name: '@barqjs/diagram',
    summary: 'Excalidraw-model whiteboard with canvas/SVG rendering & SSR viewer',
  },
];

export const ARCH_LAYERS: ArchLayer[] = [
  {
    step: '01',
    title: 'Authoring Surface',
    subtitle: 'TypeScript JSX · Zero-runtime CSS · Typed RPC',
    accent: 'slate',
    items: [
      { name: 'TSX Components', detail: 'Fine-grained signals + live destructured props' },
      { name: 'css`` & atoms()', detail: 'Co-located nested & atomic styles' },
      { name: 'createFileRoute()', detail: 'File-tree typed params & loaders' },
      { name: 'createServerFn()', detail: 'Validated GET/POST server endpoints' },
    ],
  },
  {
    step: '02',
    title: 'Rust Oxc Compiler',
    subtitle: '@barqjs/compiler · Single native AST pass',
    accent: 'amber',
    items: [
      { name: 'Template Cloning', detail: 'Static HTML templates + fused DOM effects' },
      { name: 'CSS Extraction', detail: 'Deterministic atomic stylesheet + JS erasure' },
      { name: 'RPC Stubbing', detail: 'Client stubs + server handler isolation' },
      { name: '32 Diagnostics', detail: 'BARQ001–BARQ035 with fixes & `barq check`' },
    ],
  },
  {
    step: '03',
    title: 'Bundler Integration',
    subtitle: 'One plugin call for Vite or Rsbuild',
    accent: 'cobalt',
    items: [
      { name: '@barqjs/vite', detail: '`barq()` plugin for Vite dev, SSR & Start' },
      { name: '@barqjs/rsbuild', detail: '`pluginBarq()` for Rspack / Rsbuild builds' },
      { name: '@barqjs/cli', detail: '`barq check --json --fix` without booting dev server' },
      { name: '@barqjs/diagnostics', detail: 'Agent & test attribution artifact + dev endpoint' },
    ],
  },
  {
    step: '04',
    title: 'Runtime & Targets',
    subtitle: 'DOM · Streaming SSR · Static · Custom Hosts',
    accent: 'emerald',
    items: [
      { name: '@barqjs/core + web', detail: 'Direct DOM updates, hydration & `<Portal>`' },
      { name: '@barqjs/server + start', detail: 'Streaming SSR, prerendering & HTTP server' },
      { name: '@barqjs/aria + ui + arc', detail: 'Full 3-tier accessible design stack' },
      { name: '@barqjs/universal + three', detail: 'Custom host renderers & Three.js JSX scenes' },
    ],
  },
];

export const BENCHMARK_ROWS: BenchmarkRow[] = [
  {
    label: 'SSR renderToString',
    metric: '100-card storefront · higher is better',
    barq: 20798,
    solid2: 12818,
    solid19: 20816,
    unit: 'renders/s',
    better: 'higher',
    note: '1.62× faster than Solid 2.0 on the exact same 100-card storefront fixture (equal HTML verified).',
  },
  {
    label: 'SSR renderToStream',
    metric: 'Drained stream · higher is better',
    barq: 15158,
    solid2: 10019,
    solid19: 745,
    unit: 'renders/s',
    better: 'higher',
    note: '1.51× faster than Solid 2.0 and 20.3× faster than Solid 1.9, with per-boundary timeouts.',
  },
  {
    label: 'JFB Swap Rows (4× CPU)',
    metric: 'Script lane median · lower is better',
    barq: 0.188,
    solid2: 0.662,
    solid19: 0.653,
    unit: 'ms',
    better: 'lower',
    note: '3.5× lower latency swapping rows in js-framework-benchmark under 4× CPU throttling.',
  },
  {
    label: 'Compiler Output Size',
    metric: 'Sum of gzip across 137 compiler fixtures · lower is better',
    barq: 52.16,
    solid2: 53.96,
    unit: 'KB gzip',
    better: 'lower',
    note: 'Tighter compiled output across all 137 shared compiler fixtures (52,161 B vs 53,960 B gzip).',
  },
];

export const ECOSYSTEM_FAMILIES: EcosystemFamily[] = [
  {
    id: 'core',
    eyebrow: 'Core & Compiler',
    title: 'Reactivity, Rust compilation & build plugins',
    description:
      'Fine-grained signals, direct DOM updates, zero-runtime styles, and first-class Vite & Rsbuild plugins.',
    docHref: '/reference/packages',
    packages: [
      { name: '@barqjs/core', role: 'Signals, stores, control flow' },
      { name: '@barqjs/web', role: 'DOM renderer, hydrate, Portal, head' },
      { name: '@barqjs/compiler', role: 'Native Rust Oxc JSX & CSS compiler' },
      { name: '@barqjs/css', role: 'Zero-runtime nested & atomic styles' },
      { name: '@barqjs/vite', role: 'Unified Vite plugin (`barq()`)' },
      { name: '@barqjs/rsbuild', role: 'Unified Rsbuild / Rspack plugin' },
    ],
  },
  {
    id: 'fullstack',
    eyebrow: 'Full-Stack & Data',
    title: 'Typed routing, streaming SSR & TanStack adapters',
    description:
      'End-to-end typed routes, server functions, streaming SSR, queries, live DB collections, forms, tables, and virtualization.',
    docHref: '/guide/data-and-forms',
    packages: [
      { name: '@barqjs/router', role: 'File routes, loaders, prerendering' },
      { name: '@barqjs/start', role: 'Server functions, middleware, cookies' },
      { name: '@barqjs/server', role: 'renderToString & renderToStream' },
      { name: '@barqjs/query', role: 'TanStack Query adapter for Barq' },
      { name: '@barqjs/db', role: 'Live queries over TanStack DB' },
      { name: '@barqjs/form', role: 'Typed forms & validation' },
      { name: '@barqjs/table', role: 'Headless tables on TanStack Table' },
      { name: '@barqjs/virtual', role: 'Virtualized lists & grids' },
    ],
  },
  {
    id: 'design',
    eyebrow: 'Design System & Rich UI',
    title: 'Aria, UI, Arc, icons, rich-text & whiteboards',
    description:
      'A complete accessible visual layer from headless WAI-ARIA primitives to editors, charts, terminals, and IDE workbenches.',
    docHref: '/guide/design-system',
    packages: [
      { name: '@barqjs/aria', role: 'Headless WAI-ARIA interactions' },
      { name: '@barqjs/ui', role: '66 styled components + 24 themes' },
      { name: '@barqjs/ui-cli', role: '`barq-ui add` component copier' },
      { name: '@barqjs/arc', role: '173 SaaS & app components' },
      { name: '@barqjs/arc-* (7)', role: 'Charts, chat, code, editor, monaco, terminal, workbench' },
      { name: '@barqjs/lucide', role: '2,092 Lucide icons (+308 aliases)' },
      { name: '@barqjs/lexical', role: 'Lexical rich text + Yjs collaboration' },
      { name: '@barqjs/diagram', role: 'Excalidraw-compatible diagrams' },
    ],
  },
  {
    id: 'tooling',
    eyebrow: 'Tooling, Testing & Custom Hosts',
    title: 'CLI checks, agent diagnostics & custom renderers',
    description:
      'Static checking, test harnesses, browser primitives, and custom host renderers including Three.js.',
    docHref: '/compiler/ai-and-agents',
    packages: [
      { name: 'create-barq', role: 'Interactive project scaffolder' },
      { name: '@barqjs/cli', role: '`barq check --json --fix` CLI' },
      { name: '@barqjs/diagnostics', role: 'Agent-consumable findings artifact' },
      { name: '@barqjs/testing', role: 'Component, route, a11y & SSR tests' },
      { name: '@barqjs/primitives', role: 'Observers, events, motion & APIs' },
      { name: '@barqjs/universal', role: '`createRenderer` for non-DOM hosts' },
      { name: '@barqjs/three', role: 'Declarative Three.js JSX scenes' },
    ],
  },
];

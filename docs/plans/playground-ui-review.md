# Playground UI review

A design review of the two playgrounds built on the playground kit,
kadena-rs's Pact playground and moonproof's Midnight Compact playground,
against the bar the kit set: an editor at vscode.dev's or StackBlitz's level.
It lists what is wrong in each view, specifies a redesign for each view that
falls short (moonproof's Audit panel first), names the barq primitives the
redesign needs, and ends with phases, costs and decisions.

Nothing here is built. The moonproof playground is being migrated by another
agent as this is written, so its sections describe the state captured on
2026-12-05 and its work waits for that migration to land.

## How this was measured

- Both apps at 1440x900, light and dark, captured with ferridriver. moonproof
  ran from its dev server (`vite` on port 5481) and, because the other agent's
  edits reloaded the page and dropped the open project twice, from a
  production build served statically (port 5483, no preview origin).
  kadena-rs ran from its dev server (port 5482).
- vscode.dev in Dark Modern and Light Modern for the reference: Problems
  (tree and table), Source Control, Settings, a details editor (Welcome), the
  Extension details page, Outline, Output and Peek. vscode.dev has no Testing
  view without a test extension, so Testing is described from the product,
  not captured.
- Computed styles read from the live pages for the census below.

Screenshots are under `.ferridriver/artifacts/uireview/` in the workspace
root. Names used below: `mp-*` is moonproof (`mp-lab-*` is the Privacy Audit
Lab example, which has findings), `kd-*` is kadena-rs, `vscode/vscode-*` the
reference. Each view exists in `-light` and `-dark`.

### The census

- vscode.dev: tree and list rows 22px, table rows 24px, 8px indent per level,
  side bar header 32px, panel title bar 32px, panel tabs 13px at 400 weight,
  row text 13px with detail at 13px and 0.7 opacity, count badges 16px with
  10px text, status bar 12px text. One control radius (4px), none on chrome.
- moonproof with the contract page's Audit tab open: seven text sizes (13,
  12.8, 12, 11, 24, 10, 16px), five radii (0, 3.6, 4.8, 6, 15.6px), six
  button heights (21, 22, 25, 26, 32, 36px). Run log rows 32 to 50px.
- kadena-rs with a module page and the deploy view: seven text sizes (13, 12,
  11, 12.8, 10, 11.5, 16px), the same five radii, nine button heights (18 to
  45px). Deploy steps 46px.

Both apps are over the checklist in `playground-preview-and-quality.md` 4.2
(four sizes, two radii, three control heights). Most of the excess comes from
barq parts (`StatCard`'s 24px value, `Badge`'s pill radius, `DataTable`'s
comfortable rows inside a "compact" density), so most fixes are barq's.

## What is wrong, across both apps

The same faults recur in most views. They are listed once here and referred
to by name below.

- Badges as decoration. Headers carry pills that are plain facts:
  "Compact 0.29.0", "Local Simulator", "Module", "Chain 0", "Write", "max
  k=7, 74 rows", "MP001 to MP005 pass", "development", "Simulator",
  "free.token". vscode.dev's details editors put facts on a muted meta line
  and keep badges for counts (`vscode/vscode-extension-light.png`).
- Alert colours as decoration. A red "2 findings" pill and red "Falsified"
  words beside the same findings' own red icons; an amber "Unknown" for a Low
  finding; a peach row background for every changed ledger value; a filled
  accent button in the title bar of both apps. Tone colour belongs on the
  status glyph only.
- Cards in cards. moonproof's Audit tab is a `SymbolPage` tab holding a
  `Pane` holding `PaneSection`s holding a bordered `CheckResults` card and a
  grid of bordered `StatCard`s. The call form's Witnesses and the deploy
  view's Private state are bordered accordion cards inside a side bar. Run
  logs and profile tables draw a rounded border inside a panel that already
  has edges.
- Dashboard type in an editor. `StatCard` values at 24px ("0 passed, 0
  reverted" wraps to two lines), the 26px heading scale of a web page, where
  an editor shows 13px rows.
- Rows too tall. Run log rows of 32 to 50px, deploy steps of 46px, module
  members of 78px (three lines repeating the name in the signature), where
  vscode.dev's are 22 to 24px.
- Filter rows that cost a row. Every list panel (Problems, Transactions,
  Audit checks) spends a 36px row on a full-width filter input and chips.
  vscode.dev puts the filter and the view's actions in the panel's title bar
  (`vscode/vscode-problems-dark.png`).
- One fact in three places. moonproof shows a circuit's k and rows as a
  CodeLens, as end-of-line ghost text and in the status bar; the privacy
  result in the status bar, the Problems panel, the Audit panel and the
  contract page's Audit tab; block, time and ledger in the network picker,
  the deploy view and the status bar. kadena-rs has the compilation target in
  the title bar and in Settings, Run in the title bar and in the editor's
  actions, and funding in the Wallet view and a separate Faucet view.
- Settings in the side bar. Both apps give Settings an activity bar slot in
  the middle of the views. vscode.dev opens Settings as an editor (or, in the
  current web build, a modal) with search and a table of contents, and puts
  the gear at the bottom of the activity bar.
- Empty states that are not designed. kadena-rs's Compare tab prints its
  empty text flush left at mid height with no padding
  (`kd-module-compare-dark.png`); the deploy view's "Plan or deploy to see
  the project's steps" sits against the border (`kd-view-deploy-and-run-dark.png`);
  moonproof's unavailable preview prints unstyled text over the editor
  (`mp-audit-lab-initial-prod-light.png`); moonproof's Branches coverage shows
  "0 of 0" with an empty meter.
- Jargon in the chrome. `Privacy: MP001-MP005 PASS`, "ZKIR max k=6",
  "MoonIr coverage", "Est. DUST ... specks", "Rows of 2^k". The words are
  right in a report and wrong as the first thing a reader meets.

## The two apps side by side

Where the apps differ for the same concept, one of them is right or neither
is. The redesign in the next sections removes each difference.

- Primary action. kadena-rs has a filled Run in the title bar and a run icon
  in the editor's actions; moonproof has a filled Deploy in the title bar and
  inspect and audit icons in the editor's actions.
- Panels. kadena-rs: REPL, Problems, Output, Transactions, and "ZK /
  Midnight" when the target is not Kadena. moonproof: Console, REPL,
  Problems, Output, Transactions, "Audit & Profile". Order and names differ.
- Catalogue view. moonproof's Contracts groups by "Deployed on ..." and
  "Compiled" and puts "0 calls" at the row's end where a count would be;
  kadena-rs's Modules groups by namespace with a chain scope toggle. Labels
  truncate before descriptions in moonproof ("regist..." beside a full
  address, `mp-lab-panel-audit-max-dark.png`).
- Contract page and module page. Both are `SymbolPage`, but moonproof's tabs
  are Overview, Circuits, Ledger, Private state, SDK, Audit and kadena-rs's
  are Overview, Code, Functions, Capabilities, Pacts, Tables, Schemas,
  Constants, Compare. moonproof has no Code tab; kadena-rs has no analysis.
  Member rows are two lines in moonproof and three in kadena-rs. The
  Overview's label column is 240px in both, wider than its longest label.
- Call result. moonproof: "Called in block 3 k=7, 74 rows", the value, the
  ledger change on a peach background, then Sender and Took as a two-column
  list (`mp-lab-contract-circuits-result-light.png`). kadena-rs: "Read 16
  gas", the value, a request key in a boxed code pill
  (`kd-module-call-result-light.png`). Same concept, two layouts.
- Deploy. kadena-rs's deploy view is target, manifest network, a Deploy
  button with its summary, signers and `PipelineSteps`
  (`kd-view-deploy-and-run-deployed-dark.png`). moonproof's is network facts
  stacked one per two lines, time travel buttons, a one-step plan, a
  constructor form with accordion cards, "Deploy again", join, look up and
  import (`mp-view-deploy-network-light.png`).
- Wallet. Both start with the same `AccountCard`. kadena-rs then lists dev
  accounts, signing history and its own settings, and has a separate Faucet
  view. moonproof lists keys, accounts with balances, in-app wallets,
  extensions and history, and funds from the card.
- Run log. Both use `RunLog` with the same columns, which is right. moonproof
  shows a call as `registry.incrementBy()` without its argument, puts the
  contract address under Reference where a transaction hash belongs, and
  does not record the deploy an example runs on open.
- Analysis. moonproof's Audit & Profile panel and kadena-rs's ZK / Midnight
  panel report the same kind of thing (taint findings, circuits and their
  sizes, a target's capabilities) in two unrelated layouts
  (`mp-lab-panel-audit-max-dark.png`, `kd-panel-zk-midnight-max-light.png`).

## moonproof Audit panel

### What the audit reports

Read from `crates/privacy-audit`, `crates/playground-wasm` and the
playground's `compact/protocol.ts`:

- Static findings from `audit_ir` over the contract's MoonIR. Five rules:
  MP001 direct witness disclosure (High), MP002 derived witness disclosure
  (High), MP003 implicit control-flow leak (Medium), MP004 weak commitment
  randomness (High), MP005 unconstrained witness (Low). Each finding carries
  its rule, severity, contract, circuit, `source` (the tainted origin:
  `witness:localCount`, `arg:amount`, `field:Note.blinding`), `sink` (a
  ledger operation with field, ADT and operation; an event; the exported
  return; a cross-contract call; a commitment opening; a secret-guarded
  effect; or "no assert"), a message, a remediation, and a `span` and
  `source_file` when the IR's debug info has one.
- The report also carries `circuits_analyzed` and `witnesses_found`, and the
  SARIF 2.1.0 rendering of it.
- An allowlist (`StaticAuditOptions.allow`, written in `moonproof.toml`'s
  `[audit] allow`) that suppresses an intended disclosure by
  `MP001::contract.circuit::witness:secret` and shorter forms. The desktop
  language server offers it as a quick fix.
- Dynamic leaks from each simulated call: a witness value of eight or more
  bytes, six or more characters, or 10,000 or more appearing verbatim in the
  public return or in ledger state written by the call (rule
  `MP001-DYNAMIC`).
- The circuit profile: per circuit, ZKIR major version, k, rows used of 2^k,
  utilisation, whether it is past the 85% cliff, headroom rows, public
  inputs, instruction count, top opcodes, and a budget estimate (read time,
  compute time, block usage, bytes written and churned as percentages, and
  DUST in specks).
- Coverage per deployed instance: circuits, branches, ledger operations,
  emits and asserts hit, as counts and as LCOV.

### What the playground does with it

- The TypeScript type drops `source`, `sink`, `span`, `source_file`,
  `circuits_analyzed` and `witnesses_found`, so nothing downstream can say
  where a finding is or what flowed where.
- The playground's language server (`playground-wasm/src/lsp.rs`) places
  every finding on its circuit's declaration line, characters 0 to 80, so
  MP001 underlines `export circuit incrementBy(...)` instead of
  `return disclose(observed)` three lines below
  (`mp-audit-lab-editor-light.png`). The desktop server finds the sink by
  syntax (`crates/lsp/src/syntax.rs`); the playground's does not use that.
- Hovers print the message as plain text with its Markdown backticks and an
  em-dash joined "Fix:" (`mp-audit-lab-editor-hover-light.png`).
- The playground runs the audit with `StaticAuditOptions::default()`, so
  `moonproof.toml`'s allowlist is ignored, and offers no "allow" quick fix.
- The Audit panel draws findings with `CheckResults`, the formal
  verification list: High becomes "Falsified", everything else "Unknown",
  and a clean contract one "Proved" row. A Low MP005 reads as an amber
  "Unknown" (`mp-audit-lab-panel-light.png`). The name is a concatenated
  `[MP001] incrementBy: <message>`, rows have no location, so nothing jumps
  to source, and Problems shows the same findings as error and info
  (`mp-audit-lab-problems-light.png`).
- The profile is a `DataTable` with a bordered rounded frame, a "max k=7, 74
  rows" pill in the section header and a meter column; coverage is four
  `StatCard`s at 24px.
- The same view is drawn a second time as the contract page's Audit tab,
  which shows "No contract analysed yet" whenever another contract is the
  one in focus, since the analysis is held for one contract at a time.
- Dynamic leaks are kept as the last twenty across every contract and shown
  under whichever contract is in focus.
- The status bar has two items for it ("ZKIR max k=7 · 74 rows", "Privacy: 2
  finding(s)"), each opening the panel.

### Redesign

The audit is analysis output, and an editor already has a place for each
part of it: findings are problems with a richer detail, circuit costs are
facts about a declaration, coverage belongs to tests, and the full report is
a document. The panel becomes the triage view over all of it.

#### Panel name and placement

- Bottom panel tab "Analysis", after Transactions. The tab's count is the
  number of findings, in the neutral badge (the severity colour is on the
  rows). The same panel in kadena-rs replaces "ZK / Midnight" (below).
- Status bar: one item at the end group, a shield glyph and the findings
  count ("2"), tooltip "Privacy audit of registry: 1 high, 1 low. Largest
  circuit k=7.", pressing it shows the panel. The ZKIR item goes.

#### Panel title bar (the 32px tab strip, through the panel's `actions`)

- A compact filter field (24px, 200px wide, "Filter, e.g. MP001 or
  localCount"), a severity menu (filter glyph; High, Medium, Low, Allowed,
  each a checkbox item), a Group by menu (Circuit, Rule, Severity, None),
  Collapse all, Analyse again, Open report, and a More menu with Export
  SARIF and Export LCOV. Then the panel's own maximise and close. No filter
  row inside the panel.

#### Body

- A horizontal split, results tree on the start side (about 55%), detail on
  the end side, resizable and remembered. Under 720px the detail closes and
  Enter opens it as a peek, as vscode.dev's Peek does
  (`vscode/vscode-peek-dark.png`).
- Tree, grouped by circuit by default, 22px rows, 8px indent:
  - The contract: `registry`, description "1 circuit, 1 witness, 5 rules,
    analysed 03:27".
  - Each circuit: `incrementBy`, description "k=7, 74 of 128 rows", the
    findings count as a neutral badge, and a 40px inline meter of
    utilisation that turns warning only past the cliff.
  - Each finding: the severity glyph (High error, Medium warning, Low info,
    the editor's own mapping), the message with code spans rendered as code
    ("Witness `localCount` reaches the exported return"), the rule code muted
    after it ("MP001"), and the location at the row's end ("Ln 28, Col 10").
  - Findings observed at runtime sit under the circuit with an "observed"
    description and a link glyph to the run that saw them; they are kept per
    contract, not globally.
  - An allowed finding (matched by the allowlist) is hidden by default and
    shown muted with an "allowed" description when Allowed is ticked.
  - Grouped by rule, the first level is the rule ("MP001 Direct witness
    disclosure") and the second the circuit. Grouped by severity, the first
    level is High, Medium, Low.
- A clean contract has its circuit rows and, under the contract, one muted
  line: "No privacy findings. 5 rules checked across 1 circuit." No green,
  no "Proved", no "PASS".
- Detail of a finding:
  - Heading: the severity glyph, the rule's title ("Direct witness
    disclosure"), its code as a link to the rule's documentation.
  - The message, with code spans.
  - Flow: a `TraceView` of two or three steps, each with its location and
    selectable: source ("witness `localCount`", registry.compact 23), the
    circuit it passes through, sink ("exported return", registry.compact 28,
    or "ledger `round` (Counter.increment)" for a ledger operation).
  - Fix: the remediation, with code spans.
  - Actions as quiet buttons in one row: Go to sink, Allow this disclosure
    (shows the `moonproof.toml` change in a confirm before writing it), Copy
    as SARIF.
- Detail of a circuit: a two-column property list with a 120px label
  column. It holds k, rows used of capacity with a meter, headroom, public
  inputs, instructions and the ZKIR version. "Top operations" follows as a
  short list (`impact` 3, `constrain_bits` 2, `output` 1). "Estimated cost"
  comes last: DUST, then read time, compute time, block usage, bytes written
  and bytes churned as percentages of the block's limits. The cliff is one
  sentence of warning text when it applies.
- Detail of the contract: the counts by severity, allowlisted and observed
  findings, and the rules checked.

#### Interactions

- A press selects the row and reveals the location in the editor without
  moving focus (vscode.dev's preview open). Enter or a double press opens it
  and moves focus to the editor. Arrows move, Left and Right fold, typing
  filters.
- In the editor, F8 and Shift+F8 already walk problems; the findings are
  problems (below), so they take part.
- A context menu on a finding: Copy, Copy message, Allow this disclosure,
  Open rule documentation.
- Analysis runs when a contract's source comes to the front or a build
  finishes, as now; the panel shows which contract it is about in the
  contract row, and switching the source in front switches the tree. Findings
  for every compiled contract are kept, so a contract page never says "not
  analysed" because another one is in focus.

#### In the editor

- Findings are published as diagnostics on the sink's range, found as the
  desktop server finds it (by syntax for the rule: `disclose(...)` or
  `return` for MP001 and MP002, the `if` for MP003, the commitment call for
  MP004, the witness call for MP005), with related information pointing at
  the source's declaration ("witness `localCount` is declared here"). Severity
  as in the tree. The message is the finding's, without the "[MP001]" prefix,
  since `code` already carries it.
- Hovers render Markdown.
- Quick fixes: "Allow MP001 for `localCount` in moonproof.toml" (the same
  allow key the desktop server writes), and "Show in Analysis".
- One CodeLens line above each exported circuit: "Call · k=7, 74 of 128 rows ·
  2 findings", each part a command (call form, circuit detail, findings
  filtered to the circuit). The end-of-line ghost text annotation
  (`// ZKIR v3 · k=7 · ...`) goes; it repeats the lens.

#### Coverage

- Coverage moves to the Tests view, as vscode.dev's Test Coverage section
  does: per contract, per circuit, branches, ledger operations and asserts
  hit, with a percentage and a thin bar, and "0 of 0" shown as "none".
- "Show coverage" in the editor's actions and the palette draws covered and
  uncovered lines in the gutter from the LCOV. Export LCOV is in that
  section's actions.

#### Full report (an editor tab)

- "Open report" in the panel, the status item's menu and the palette opens
  "Analysis: registry" as an editor tab. Its layout is a details editor's
  (`vscode/vscode-extension-light.png`). The header has the shield glyph, the
  title, a muted meta line ("Compact 0.29.0 · 1 circuit · 1 witness · 5
  rules · analysed 03:27") and actions (Analyse again, Export SARIF, Export
  LCOV). Line tabs sit below it.
- Findings tab: the same tree grouped by rule and expanded, each finding
  with its remediation inline, and a facts column at the end with the counts.
- Circuits tab: a sortable table of 24px rows with circuit, k, rows,
  capacity, utilisation, headroom, public inputs and estimated DUST.
- Coverage tab: as in the Tests view.
- Rules tab: MP001 to MP005 with severity and description, then the
  allowlist read from `moonproof.toml`, each entry removable.

#### States

- Before any build: "Build the project or open a .compact file to analyse
  it." with an Analyse button, in arc's empty state part.
- Analysing: nothing for 300ms, then a skeleton of the tree's rows; the tab
  shows a progress line.
- A contract that did not compile: "registry has no compiled artifact." with
  "Show problems".
- The audit failed: the reason, and "Show output".

The contract page loses its Audit tab. Its Overview gains an "Analysis" row
("1 high, 1 low finding; largest circuit k=7") that shows the panel, and its
circuit members show "k=7, 2 findings" as their description.

### barq parts it uses

`ResultTree` (new, below) for the tree and its toolbar, `TraceView` for the
flow, `PropertyList` for the details, `Meter` at a new `xs` size in rows,
`SymbolPage` in its details form (below) for the report, `DataTable` for the
report's Circuits tab, `TestResults` with a coverage section (below), and
arc-monaco's gutter decorations for coverage (below).

## Other moonproof views

### Title bar

- Problems: a filled accent Deploy beside the pickers; Preview as a labelled
  button; the network trigger repeats the block number and ledger.
- Redesign: no filled button in the title bar. Deploy is the deploy view's
  primary action and an editor action on a contract's source and page
  (rocket glyph), and a palette command. Preview is a toggle icon among the
  layout icons at the end, as vscode.dev's panel and side bar toggles are.
  The network trigger shows the network's name and dot only; the block and
  ledger move into the status item's tooltip.

### Contracts view

- Problems: "0 calls" at the row's end reads as a count; the label truncates
  before the description; "Deployed on Local Simulator" as a group name.
- Redesign: group names "Deployed" and "Compiled", the network in the view's
  header description. A deployed row is the name with the short address as
  its description, which truncates first; calls go to the tooltip. Hover
  actions on a row: Call (opens the page on Circuits), Copy address, and
  Deploy on a compiled row. Enter opens the page, as now.

### Contract page

- Problems (`mp-contract-overview-light.png`, `mp-lab-contract-*-dark.png`):
  header pills; a bold monospace title; a 240px label column; no Code tab;
  the Audit tab (above); Witnesses as a bordered accordion card; the call
  result's peach rows; "1 circuits, 1 ledger fields".
- Redesign, on `SymbolPage`'s details form:
  - Header: Box glyph, `registry` in the UI font at 16px and 600, meta line
    "Compact 0.29.0 · Local Simulator · 0x278c…ba23 (copy) · 1 call",
    actions Deploy (only when not deployed) and a More menu (Copy address,
    Open source, Open audit report).
  - Tabs: Overview, Code, Circuits, Ledger, Private state, SDK. Code is the
    contract's source, read-only with go-to, as kadena-rs has.
  - Overview: a property list with a 120px label column, and an aside column
    with Analysis and the last five runs of this contract.
  - Circuits: member rows of two lines (name; signature on one line in 12px
    mono, truncated with the full text as its title), description "k=7, 2
    findings". The form's Witnesses becomes a disclosure row ("Witness
    answers: types' defaults", chevron) without a card.
  - Call result, shared with kadena-rs: one status line ("Succeeded in block
    3 · 74 rows · 1 ms"), the value, the state change as `ValueInspector`
    compare with a change bar in the gutter and the old value struck
    through, no row fill, then "Show in Transactions".
  - Pluralise: "1 circuit, 1 ledger field, 0 witnesses".

### Deploy & Network view

- Problems (`mp-view-deploy-network-light.png`, `mp-view-deploy-network-dark.png`).
  "Deploy" is the view's title and again a section's. Four network facts
  take eight lines. The time travel buttons are also in the network picker.
  The one-step plan truncates the address differently from the Contracts
  view. Private state and Witnesses are cards. A filled "Deploy again as
  alice" competes with the title bar's filled Deploy. On a remote network,
  proof server mode and URL, an indexer URL and a Blockfrost key are inline.
- Redesign, named "Deploy" and laid out as kadena-rs's (the shared deploy
  layout below):
  - Target: one row, "Local Simulator · alice", with Change opening the
    network picker.
  - Plan: `PipelineSteps` at 22px rows, a step's address as its
    description in `HashDisplay`'s truncation.
  - Arguments: the constructor's `InvokeForm` when it has arguments,
    witnesses or a private state, as disclosure rows.
  - The primary action at the end of the form: "Deploy registry as alice",
    the only filled button in the view.
  - "Other ways to add a contract", folded: Join a deployed contract, Look up
    a contract, Import a compiled contract.
  - Time travel and snapshots leave the view: they are in the network
    picker's footer, the palette and the REPL already.
  - Proof server, indexer and Blockfrost key move to Settings under
    Network, with the proof server's probe result as a status bar item when
    it is not reachable.

### Midnight Wallet view

- Problems (`mp-view-midnight-wallet-light.png`): avatars at 24px in 28px
  rows with "1,000,000 NIGHT, 10,000 DUST" as running text; a "Simulator"
  pill on the card; Send and "+100,000 NIGHT" as outlined pills; Keys
  before Accounts.
- Redesign, on the shared wallet layout (below): the card as a strip, an
  action row (Send, Fund, Open explorer), then Accounts (22px rows, 16px
  avatar, name, NIGHT balance at the end, DUST in the tooltip, the active one
  checked, hover actions Fund and Copy address), Connections (in-app wallets
  and browser extensions), History, Keys folded last. Named "Wallet", as
  kadena-rs's.

### Transactions panel and detail

- Problems (`mp-panel-transactions-detail-max-light.png`): rows of 32 to
  50px in a rounded frame; `registry.incrementBy()` without its argument; the
  contract address under Reference; the auto-deploy missing; trace kinds as
  coloured chips; "1 runs".
- Redesign: `RunLog` at 24px rows, flush. Ran shows the arguments
  (`registry.incrementBy(5)`). Reference is the transaction hash, or empty in
  the simulator. Deploys are recorded, including an example's on open. The
  detail is the shared run detail (below); trace kinds are muted words, not
  chips; dynamic leaks seen by the run are a "Findings" section linking to
  the Analysis panel. "1 run".

### Network and account pickers

- Problems (`mp-picker-network-light.png`): a facts header (block, time,
  ledger, contracts) on eight lines above the list; kadena-rs's has none.
- Redesign: no header. The footer holds the actions of the chosen network
  (for the simulator: +1 hour, +1 day, Reset; for a remote: Probe), then "An
  indexer by its URL...". The same structure as kadena-rs's.

### Settings

- One setting in a side bar view. Settings becomes an editor tab opened from
  the gear at the bottom of the activity bar (shared below), and gains the
  network settings moved out of the deploy view.

### Smaller ones

- The unavailable preview's text is drawn as arc's empty state, centred, with
  what to do.
- Opening an example and reloading reopens the last saved project, not the
  example; the example should become the open project.
- The REPL's starters are pill buttons; they are suggestions and can be the
  REPL's completion rows shown on an empty prompt.

## kadena-rs views that fall short

### ZK / Midnight panel

- Problems (`kd-panel-zk-midnight-max-light.png`): a static "Target
  capabilities" list (curve, storage, recursion, proof system) taking half
  the panel; two Compile & Inspect buttons, one filled, plus a Run action;
  section names in uppercase ("ZK & TARGET DIAGNOSTICS", "@MODEL
  DIRECTIVES"); the panel exists only when the target is not Kadena.
- Redesign: the Analysis panel, the same layout as moonproof's. Groups:
  Target diagnostics (zk-taint-leak, target-incompatible and zk-unbounded,
  as findings with locations), Circuits (each `@model [(zk)]` circuit with
  its cost detail), Verification (Pact's `verify` results, with
  `CheckResults`' verdicts as row statuses), Storage (the `zk.*` intrinsics
  and storage ADTs as rows with their kind). Analyse again is the one action
  in the title bar. The target's capabilities go to the report tab's
  Overview and the target picker's descriptions. For the Kadena target the
  panel shows Verification and a gas profile of the last run (below); it is
  not hidden.

### Faucet view

- Problems (`kd-view-faucet-light.png`): a whole activity bar view for one
  form, with quick-fill pills, amount pills, a pale filled Fund button and a
  history that duplicates the wallet's.
- Redesign: the wallet's Fund action opens the fund form as a dialog (any
  account, chain, amount), with the dev accounts as `sources`. History joins
  the wallet's. The activity bar loses a view.

### Deploy and run view

- Problems (`kd-view-deploy-and-run-dark.png`): "Target development · 2
  chains" over a "Manifest network" select, two notions of where a deploy
  goes; "free.token" as a button-looking pill under Deploy; the empty Steps
  text against the border; Deploy is a small filled button at the top while
  its result summary is beside it.
- Redesign: the shared deploy layout. Target row ("development, 2 chains;
  manifest network local"), Signers, Plan, the deployed modules as rows of
  the plan's result, Deploy at the end as the view's one filled button with
  its summary under it.

### Module page

- Problems (`kd-module-functions-light.png`, `kd-module-compare-dark.png`):
  three-line member rows that repeat the name inside the signature; pills in
  the header; the Compare empty state misplaced; the request key in a boxed
  pill.
- Redesign: the shared symbol page (below), two-line members with
  `(account:string) -> decimal` as the signature line, the call result as
  moonproof's, the request key as `HashDisplay`.

### Title bar and Settings

- The compilation target is a title bar picker and a Settings segment; keep
  the picker, drop the setting. Run leaves the title bar for the editor's
  actions, where it already is.

### REPL after Run

- Running `token.repl` prints the `expect` lines as quoted strings
  (`kd-panel-repl-light.png`), though the Tests view already reads them as
  tests (`kd-view-tests-dark.png`). The REPL ends a file run with one line,
  "6 expectations passed", linking to the Tests view.

## Shared vocabulary

One layout per concept; only the domain's data differs. Each item names the
part both apps use and what differs by domain.

Workbench

- Activity bar, top to bottom: Explorer, Search, Tests, the catalogue
  (Contracts or Modules), Deploy, Wallet. At the bottom: the gear (Settings,
  Keyboard shortcuts, Theme).
- Panels, in this order and with these names: Problems, Output, Console (the
  preview's, when the project has an app), REPL, Transactions, Analysis.
- Title bar: brand, project, the target picker where the language has
  targets, the palette, the network picker, the account picker, then layout
  toggles (preview), download, share, theme. No filled button.
- Status bar, start: network (tone dot and name), account, problems counts.
  End: analysis (shield and count), cursor, language.
- Exactly one filled button per view or dialog: its primary action.

Catalogue view

- `CatalogView`. Group rows: plain names with a count. Item rows: name, then a
  muted description (address or chain) that truncates first, hover actions
  for the item's two most common actions. Scope toggles in the view's header
  when there are scopes.

Symbol page (contract, module)

- `SymbolPage` in its details form: glyph, name at 16px and 600 in the UI
  font, one muted meta line, actions at the end (the primary one filled only
  when the page's purpose is it, such as Deploy for an undeployed contract).
- Tabs in this order: Overview, Code, the callables (Circuits or Functions),
  the other declarations (Capabilities, Pacts, Schemas, Constants), state
  (Ledger or Tables), the page's own (Private state, SDK, Compare).
- Overview: a property list with a 120px label column and an aside with
  Analysis and recent runs.
- Members: two-line rows, name and signature, description for counts.

Call form and result

- `InvokeForm`. Result: a status line ("Succeeded in block 3 · 74 rows · 1
  ms", "Read · 16 gas · 12 ms"), the value, the state change as
  `ValueInspector` compare, then the reference as `HashDisplay` and "Show in
  Transactions". The facts are in this order: status, where, cost,
  duration, reference.

Deploy view

- Target row, Signers when the chain has them, Plan (`PipelineSteps`),
  Arguments (`InvokeForm` of kind constructor) when needed, the primary
  action at the end with the outcome under it, then "Other ways" folded.

Wallet view

- `AccountCard` strip, an action row (Send, Fund, Explorer), Accounts as
  22px rows, Connections, History, Keys folded. Fund opens one dialog.

Run log and run detail

- `RunLog` at 24px rows: Status, Time, Kind, Ran (with arguments), Where,
  Cost (DUST or gas), Reference. Detail: the status line, a property list,
  the state change, the trace (`TraceView`, muted kind words), events, and
  findings when the run produced any.

Analysis panel and report

- As specified for moonproof above. moonproof's groups: Privacy findings,
  Circuits, Observed at runtime. kadena-rs's: Target diagnostics, Circuits,
  Verification, Storage, Gas. The report tab is the same details form.

Settings

- An editor tab from the gear, with search and a table of contents, rows as
  `SettingRow`s from the app's `defineSettings`. Groups: Editor, Network,
  Preview, and the language's own.

Words

- Severity words are the editor's (Error, Warning, Info). Outcomes are
  "Succeeded" and "Failed". Units follow amounts in muted text. Counts are
  pluralised. Addresses and hashes use `HashDisplay`'s one truncation with
  copy on hover.

## New and extended barq primitives

### 1. `ResultTree` (arc-workbench), with `ProblemsPanel`, `CheckResults` and `TestResults` on it

The tree under the Analysis panel. `ProblemsPanel`, `CheckResults` and
`TestResults` each draw their own list with their own toolbar today, so a
fourth would be a parallel surface. Each becomes a configuration of this one:
their names and props stay, their rows and toolbars become `ResultTree`'s.

```ts
type ResultStatus =
  | ProblemSeverity                                   // error, warning, info, hint
  | TestStatus                                        // passed, failed, running, queued, skipped
  | CheckVerdict                                      // proved, falsified, unknown, error, timeout
  | (string & Record<never, never>);                  // a caller's own, described by `statuses`

interface ResultItem {
  id: string;
  label: Child;                                       // the message; code spans drawn as code
  description?: Child;                                // muted, after the label; truncates first
  status?: ResultStatus;
  code?: { value: string; href?: string };            // MP001, ts(2322)
  location?: SourceLocation;                          // shown as "Ln 28, Col 10" at the end
  related?: readonly { message: Child; location: SourceLocation }[];
  meter?: { value: number; max: number; label: string; tone?: Tone };
  count?: number;                                     // a neutral badge
  muted?: boolean;                                    // an allowed finding
  keys?: Readonly<Record<string, string>>;            // what `groupings` read: circuit, rule, severity
  children?: readonly ResultItem[];
}

interface ResultGrouping {
  id: string;                                         // "circuit"
  label: string;                                      // "Circuit"
  group: (item: ResultItem) => { id: string; label: Child; description?: Child; icon?: Child } | undefined;
}

interface ResultTreeProps extends Customisable<Slots> {
  items: readonly ResultItem[];
  statuses?: Readonly<Record<string, StatusLook>>;    // word, tone, glyph per status
  groupings?: readonly ResultGrouping[];
  groupBy?: string; defaultGroupBy?: string; onGroupByChange?: (id: string) => void;
  shownStatuses?: readonly string[]; onShownStatusesChange?: (statuses: string[]) => void;
  query?: string; onQueryChange?: (query: string) => void;
  selected?: string; onSelect?: (item: ResultItem) => void;
  onOpen?: (item: ResultItem, options: { preserveFocus: boolean }) => void;
  actions?: (item: ResultItem) => readonly ActionItem[];   // context menu and hover actions
  detail?: (item: ResultItem) => Child;               // drawn beside the tree; a peek when narrow
  toolbar?: "inline" | "external" | false;            // external: the controls come from `resultTreeControls`
  isLoading?: boolean; errorMessage?: string; empty?: Child;
  "aria-label"?: string;
}

// The same state the tree reads, for a panel's `actions` to draw the filter, the
// status menu and the Group by menu in the panel's title bar.
function resultTreeControls(options: { groupings?; statuses? }): {
  state: ResultTreeState;                             // pass as the tree's controlled props
  Controls: () => Child;
};
```

- Rows 22px, 8px indent, glyph 16px, label 13px, description, code and
  location 12px muted. Group rows have a chevron, a glyph, a description and a
  count.
- `ProblemsPanel` is `ResultTree` grouped by document with severities as
  statuses; `CheckResults` grouped by document or none with verdicts;
  `TestResults` grouped by suite with test statuses and its own detail (the
  failure and its diff).
- Built on arc's `TreeView` (keyboard, type-ahead, `openOn`), so the
  interaction is the explorer's.

### 2. `SymbolPage` details form (arc-workbench)

```ts
interface SymbolPageProps {
  // existing: title, facts, sections, section, member, actions, pinned, empty, storageKey
  icon?: Child;
  meta?: readonly Child[];                            // the muted line, joined by " · "
  description?: Child;
  aside?: (section: string) => Child | undefined;    // the column at the end of a tab
}
```

`badges` goes (no caller keeps it once both apps move their facts to `meta`);
the title is the UI font at 16px and 600; the Overview's label column is
120px. The report tab is a `SymbolPage` with this form.

### 3. Coverage in `TestResults`, and the gutter (arc-workbench, arc-monaco)

```ts
interface CoverageNode {
  id: string;
  label: string;
  location?: SourceLocation;
  measures: readonly { id: string; label: string; hit: number; total: number }[];
  children?: readonly CoverageNode[];
}

interface TestResultsProps {
  // existing
  coverage?: readonly CoverageNode[];                 // a Coverage section under the tests
  onShowCoverage?: (node: CoverageNode) => void;
}

// arc-monaco, through the playground's editor options:
interface EditorCoverage { lines: ReadonlyMap<number, "covered" | "uncovered" | "partial"> }
editor={{ coverage: (path) => EditorCoverage | undefined }}
```

A total of 0 is drawn as "none" with no bar. Gutter marks follow vscode.dev's
test coverage colours from the theme's tokens.

### 4. Settings as an editor tab (arc-playground)

`createPlayground`'s `settings` already holds the app's `defineSettings`. The
composition opens them in an editor tab (`settings://`) with arc's
`Settings` and `SettingRow`, search and a table of contents, from the gear at
the activity bar's end; the Settings view goes. No new component.

### 5. Smaller changes to existing parts

- `Meter` gains `size="xs"` (4px, 40px wide) for rows.
- `RunLog` and `DataTable` `density="compact"` draw 24px rows with no frame
  when `flush`.
- `WorkbenchPanel` `actions` sit in the 32px strip; panels lose their own
  filter rows (`ProblemsPanel`, `RunLog`, `ConsoleLogView` get `toolbar="external"`).
- `StatCard` is not used in a workbench; the census lint (preview plan 4.3)
  flags a 24px text size inside one.
- `TraceView` kind tags render as muted words.
- Empty state placement: `SymbolPage` sections and `PaneSection` bodies centre
  arc's empty state; the census adds the playgrounds' empty states to its
  pages.

## Phases and costs

Working days for one person; estimates carry an error of about a fifth.
moonproof's phases start after its current migration lands.

1. barq (6.5 to 7.5).
   `ResultTree` and moving `ProblemsPanel`, `CheckResults` and
   `TestResults` onto it (3.5); panel title bar controls and external
   toolbars (0.5); `SymbolPage` details form (1); `TestResults` coverage and
   arc-monaco gutter coverage (1); Settings as an editor tab (0.5); `Meter`
   xs, `RunLog` and `DataTable` density, `TraceView` words, empty state
   placement (0.5); gallery examples and their baselines (0.5 to 1).
2. moonproof Analysis (4.5).
   The protocol types carry `source`, `sink`, `span`, `source_file`,
   `circuits_analyzed` and `witnesses_found`. The playground language server
   locates sinks with the desktop server's syntax locator and adds related
   information, Markdown messages and the allow quick fix, and the audit
   reads `moonproof.toml`'s allowlist (2). Then the Analysis panel and report tab (1.5);
   coverage in the Tests view and the gutter (0.5); dropping the Audit tab,
   the ghost text and the second status item, findings kept per contract
   (0.5).
3. moonproof other views (4).
   Deploy view and the network settings moving to Settings (1.5); Wallet
   (1); contract page on the details form with a Code tab and the shared
   call result (0.5); Contracts view, pickers, title bar, run log arguments,
   references and deploys (1).
4. kadena-rs (3 to 4).
   Analysis panel in place of ZK / Midnight, with Verification and a gas
   profile group (1.5 to 2); Faucet into the wallet's Fund dialog (1); deploy
   view, module page, title bar, Settings and the REPL's run summary (0.5 to
   1).
5. Enforcement. The playground screenshot suites and the census of preview
   plan phase 6 cover these views; no new cost, but they should run on the
   states above (Analysis with findings, a clean contract, a deploy plan).

Totals: barq 6.5 to 7.5, moonproof 8.5, kadena-rs 3 to 4; about 18 to 20.

A cheaper cut for the Audit panel alone: build `ResultTree` without moving
the three existing lists onto it (barq 2) and do phase 2 (moonproof 4.5),
6.5 days. It leaves four list components with four toolbars where the
user's rule is one surface, and the other views as they are.

## Decisions

1. Where findings live. In Problems as diagnostics with their real range and
   in the Analysis panel as the triage view (recommended); or the panel
   only, which keeps Problems for compiler output but loses F8 and the
   squiggle; or Problems only, which loses the flow, the circuit costs and
   grouping by rule.
2. One list core or a new tree. Move `ProblemsPanel`, `CheckResults` and
   `TestResults` onto `ResultTree` (recommended, 3.5 days in barq); or add
   `ResultTree` beside them (2 days), a parallel surface.
3. Panel name. "Analysis" in both apps (recommended), with moonproof's
   privacy findings as a group; or "Audit" in moonproof and "Analysis" in
   kadena-rs, which breaks the shared vocabulary.
4. Precise sink locations. Reuse the desktop server's syntax locator in the
   playground's server (recommended, part of phase 2); or carry statement
   spans through `compact-lift` into MoonIR, which is exact but a change to
   the lifter and the IR (estimated 3 to 5 days more in moonproof).
5. Coverage. In the Tests view with gutter marks (recommended), or kept in
   the Analysis panel.
6. The title bar's filled button. Remove it in both apps and keep Run and
   Deploy as editor actions and view primaries (recommended); or keep one
   outlined primary in the title bar for discoverability.
7. Settings. An editor tab from the gear (recommended), or keep the side bar
   view.
8. kadena-rs's Faucet view. Fold into the wallet's Fund dialog
   (recommended), or keep it as a view and remove the wallet's fund button.
9. Section labels. Keep barq's 11px uppercase (recommended: the checklist
   pins it and the change touches every view), or follow the current
   vscode.dev, which has moved its side bar and section titles to 12px
   sentence case.
10. moonproof's network settings. Proof server, indexer and Blockfrost key
    in Settings with a status item for a failing probe (recommended), or
    kept in the deploy view for a remote network.
11. Order of work. Phase 1 then 2 (recommended, the Audit panel lands on the
    shared core), with 3 and 4 in either order; or the cheaper cut first and
    the consolidation later, which means moving the Audit panel twice.

## Phase 1, built

What barq now has for the redesign, and what each app still owes.

- `ResultTree` in arc-workbench, on arc's `TreeView`, whose node `render`
  draws the row where it is built so a server render hydrates. Rows have
  status glyphs from `STATUS_GLYPHS`, messages with backtick code drawn
  as code, a checker's code with an optional link, and places as "Ln 28,
  Col 10". `groupings` give group rows that are `ResultItem`s themselves,
  such as a circuit with a meter and a count. The filter, a status menu
  (with `mutedLabel` for allowed rows) and a Group by menu draw in a
  panel's title bar through `resultTreeControls()`. Row actions show on
  hover and in a context menu with Copy. The chosen row's `detail` sits
  beside the tree, behind a split moved by pointer or keyboard and kept
  under `storageKey`. A press previews a place and keeps focus; Enter
  opens it.
- `ProblemsPanel`, `CheckResults` and `TestResults` are configurations of
  it. Their filter chips became the status menu; `onSelect` gained
  `{ preserveFocus }`; a counterexample moved to the chosen check's
  detail; `TestResults` takes `coverage` and draws a Coverage section.
- `FindingDetail` (rule, code, message, flow as a `TraceView`, fix, facts
  in a 120px column, quiet actions) and `sarifLog` (SARIF 2.1.0 from
  result rows).
- `SymbolPage` details form: `icon`, a `meta` line, `description`,
  `aside`; page and member `badges` are gone, a member has a muted
  `description`.
- arc-monaco draws `coverage` in the gutter; `Meter` has `size="xs"`;
  `TraceView` kinds are muted words; empty states centre in `PaneSection`
  and `SymbolPage`.
- Settings is an editor tab (`settings://`) from a gear at the activity
  bar's foot, with search and a table of contents over `group`ed specs.
- `createPlayground`: the Problems filter sits in the panel's title bar,
  the editor slot takes `coverage`, the app's `coverage` reaches the Tests
  view, and `goTo` takes `{ preserveFocus }`.

Not built here: `RunLog` and `ConsoleLogView` with their filters in the
title bar, type-to-filter in the tree (type-ahead moves to a row
instead), and a peek for the detail under a narrow tree (it stacks under
the tree).

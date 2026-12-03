use napi_derive::napi;

/// The renderer compiled code builds through: templates, inserts, the
/// channels and control flow over its own host.
pub const DEFAULT_MODULE_SOURCE: &str = "@barqjs/web";

/// The renderer-neutral half of the ABI: props, cells, blocks and the scope
/// reads every target emits, and the components an author imports.
pub const DEFAULT_CORE_SOURCE: &str = "@barqjs/core";

/// Where the string backend's helpers come from. Its own package rather than a
/// subpath of [`DEFAULT_MODULE_SOURCE`]: the server runtime carries a
/// serializer and a streaming loop that no client bundle may pull in, and a
/// subpath export puts that decision in the bundler's hands instead of the
/// dependency graph's.
pub const DEFAULT_SERVER_SOURCE: &str = "@barqjs/server";

/// Where `createServerFn` is imported from. Resolution is by `SymbolId`, so this
/// is the specifier the import must name and not a text the source must contain.
pub const DEFAULT_START_SOURCE: &str = "@barqjs/start";

/// Where the CLIENT stub imports `clientRpc` from, which is deliberately not
/// {@link DEFAULT_START_SOURCE}.
///
/// `@barqjs/start`'s index re-exports `context.ts`, which is `node:async_hooks`,
/// plus the middleware runner, the validators and the error classes — none of
/// which a client stub uses. Importing the index from a stub put all of it in
/// every client bundle that reached one server function, and Vite said so on
/// every build. Measured on `packages/kitchen-sink`: 25.7 kB, and once the route
/// table became a set of STATIC imports that 25.7 kB moved into the set every
/// page preloads.
///
/// The author still writes `import { createServerFn } from "@barqjs/start"` —
/// this is only where the emitted stub points.
pub const DEFAULT_CLIENT_SOURCE: &str = "@barqjs/start/client";

/// Module source for `css`/`keyframes`/`globalCss`. Resolution is by symbol,
/// so this is the specifier an import must name rather than a text the source
/// must contain.
pub const DEFAULT_CSS_SOURCE: &str = "@barqjs/css";
const DEFAULT_ROUTER_SOURCE: &str = "@barqjs/router";

/// Which half of the program is being compiled.
///
/// Orthogonal to `ssr`, which picks a BACKEND. This picks what the module is
/// FOR: under `Client` a module whose exports are all server functions is
/// replaced by stubs rather than compiled, so no handler body, no validator and
/// none of the imports the body needed reach a browser bundle.
///
/// `Server` is the default, so a caller that never heard of the axis gets what
/// it always got.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Env {
    Client,
    Server,
}

impl Env {
    fn parse(text: &str) -> Option<Self> {
        match text {
            "client" => Some(Env::Client),
            "server" => Some(Env::Server),
            _ => None,
        }
    }
}

/// Which optimisations run. The reference for an optimising
/// compiler is the same compiler with the optimisations off, so `-O0` shares the
/// front end, the IR, the ABI and the ownership model and can encode neither a
/// legacy decision nor an optimisation bug. Every field is separately flippable
/// because bisectability, not the level itself, is what the -O0/-Ox differential
/// buys.
///
/// Nothing here may change what the emitted module MEANS. Each flag removes a
/// transformation whose absence is slower or larger and never different.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Opt {
    /// P3. A `SetOnce` whose value is a proven constant migrates into the
    /// template HTML. Off: it stays a `setProp` call and a constant child stays
    /// an `insert` hole.
    pub fold: bool,
    /// P7. Two units that serialise to the same bytes share one `_tmpl$N`.
    /// Off: one template row per unit.
    pub dedup: bool,
    /// P5's anchor half. A hole anchors against a node the template already
    /// carries. Off: every hole gets its own `<!---->`.
    pub anchor: bool,
    /// P5's grouping half. A template's live bindings share one `bindEffect`.
    /// Off: every binding becomes its own live effect.
    pub fuse: bool,
    /// P6. A node is addressed from the nearest already-addressed sibling, in
    /// either direction. Off: every node descends from its own parent.
    pub walk: bool,
    /// `x={count()}` emits `count` rather than `() => count()`.
    pub eta: bool,
    /// A capture-free handler becomes a module-scope constant. Off: it is
    /// rebuilt at each use site.
    pub hoist: bool,
    /// A unit whose root sits in a return, a declarator or an arrow body emits
    /// its statements flat into the enclosing body. Off: every unit is an IIFE.
    pub splice: bool,
    /// The flow pass. On: a recognised control-flow construct is lowered onto
    /// one of `flow.ts`'s four primitives, handed the `(parent, anchor)` pair
    /// the template walk already computed and a flags integer carrying what the
    /// compiler proved. Off: it stays a `Show({…})` call and the runtime adapter
    /// does the work — a props object, an adapter frame, `(null, null)` and
    /// `flags = 0`.
    ///
    /// This is the axis that makes the -O0/-Ox differential non-vacuous: the two
    /// builds reach the same primitives by two genuinely different routes, so
    /// the `-O0` side is a real reference rather than the same bytes twice.
    pub flow: bool,
}

impl Opt {
    /// `-O0`, the differential's reference.
    pub const NONE: Self = Self {
        fold: false,
        dedup: false,
        anchor: false,
        fuse: false,
        walk: false,
        eta: false,
        hoist: false,
        splice: false,
        flow: false,
    };

    /// `-Ox`, and the default. Byte-for-byte what this compiler has always
    /// emitted.
    pub const ALL: Self = Self {
        fold: true,
        dedup: true,
        anchor: true,
        fuse: true,
        walk: true,
        eta: true,
        hoist: true,
        splice: true,
        flow: true,
    };

    /// The name every knob answers to, on the napi surface and in the Vite
    /// plugin. One table, so a listing cannot drift from what `set` accepts.
    pub const NAMES: [&'static str; 9] =
        ["fold", "dedup", "anchor", "fuse", "walk", "eta", "hoist", "splice", "flow"];

    pub fn level(level: u32) -> Self {
        if level == 0 { Self::NONE } else { Self::ALL }
    }

    /// `false` when the name is not one of [`Opt::NAMES`], so a typo surfaces as
    /// a diagnostic instead of a knob that silently did nothing.
    pub fn set(&mut self, name: &str, on: bool) -> bool {
        let field = match name {
            "fold" => &mut self.fold,
            "dedup" => &mut self.dedup,
            "anchor" => &mut self.anchor,
            "fuse" => &mut self.fuse,
            "walk" => &mut self.walk,
            "eta" => &mut self.eta,
            "hoist" => &mut self.hoist,
            "splice" => &mut self.splice,
            "flow" => &mut self.flow,
            _ => return false,
        };
        *field = on;
        true
    }
}

/// What one import resolved to, on the way in from an integration.
#[derive(Debug, Clone, PartialEq)]
pub enum ImportedValue {
    /// A string, or a class the other module generated.
    Text(String),
    /// A number, as its text: it takes a unit where the same text would not.
    Number(String),
    /// A `create` group, a `defineVars` token set or a token object, as
    /// `(member, value, numeric)`.
    Group(Vec<(String, String, bool)>),
    /// A `layer("…")` binding, as the layer it names.
    Layer(String),
}

impl ImportedValue {
    /// `[specifier, name, kind, member, value]` rows, gathered by name.
    ///
    /// A row this build does not understand is DROPPED rather than guessed at:
    /// the fold then declines exactly as it would have, which is the safe
    /// direction. Folding a value the other side did not mean would produce a
    /// class no rule was emitted for.
    fn parse(rows: Vec<Vec<String>>) -> Vec<(String, String, ImportedValue)> {
        let mut out: Vec<(String, String, ImportedValue)> = Vec::new();
        let mut group_index: rustc_hash::FxHashMap<(String, String), usize> =
            rustc_hash::FxHashMap::default();
        for row in rows {
            let [specifier, name, kind, member, value] = row.as_slice() else { continue };
            match kind.as_str() {
                "text" => {
                    out.push((specifier.clone(), name.clone(), ImportedValue::Text(value.clone())))
                }
                "number" => out.push((
                    specifier.clone(),
                    name.clone(),
                    ImportedValue::Number(value.clone()),
                )),
                "layer" => {
                    out.push((specifier.clone(), name.clone(), ImportedValue::Layer(value.clone())))
                }
                "group" | "group-number" => {
                    let entry = (member.clone(), value.clone(), kind == "group-number");
                    if let Some(&idx) = group_index.get(&(specifier.clone(), name.clone())) {
                        if let ImportedValue::Group(members) = &mut out[idx].2 {
                            members.push(entry);
                        }
                    } else {
                        let idx = out.len();
                        group_index.insert((specifier.clone(), name.clone()), idx);
                        out.push((
                            specifier.clone(),
                            name.clone(),
                            ImportedValue::Group(vec![entry]),
                        ));
                    }
                }
                _ => {}
            }
        }
        out
    }
}

/// The renderer a compiled module builds through.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum RenderTarget {
    /// The document, through `@barqjs/web`: templates, a sibling walk, the
    /// resolved channels, delegated events.
    #[default]
    Dom,
    /// A host other than the document, through the module a renderer built
    /// with `createRenderer`: every element is a `createElement` call and every
    /// attribute and event one `setProp`.
    Universal,
}

impl RenderTarget {
    fn parse(text: &str) -> Option<Self> {
        match text {
            "dom" => Some(Self::Dom),
            "universal" => Some(Self::Universal),
            _ => None,
        }
    }
}

/// One entry of `renderers`: the files it matches compile for its target,
/// importing from its module.
#[napi(object)]
#[derive(Debug, Clone, Default)]
pub struct RendererEntry {
    /// Globs matched against the file name: `*` within one path segment, `**`
    /// across segments. A pattern that does not start with `/` matches at any
    /// directory, so `src/scene/**` matches `/home/salama/app/src/scene/a.tsx`.
    pub include: Vec<String>,
    /// `"dom"` or `"universal"`.
    /// @default `"universal"`
    pub target: Option<String>,
    /// The module these files import the renderer's helpers from.
    /// @default the top-level `moduleSource`
    pub module_source: Option<String>,
}

/// One entry of `boundaries`: a component whose JSX children render through
/// another renderer than the JSX around it, the way a canvas component hosts a
/// scene graph inside a document.
#[napi(object)]
#[derive(Debug, Clone, Default)]
pub struct BoundaryEntry {
    /// The module the component is imported from.
    pub source: String,
    /// The name it is exported under.
    pub name: String,
    /// `"dom"` or `"universal"`: what its children compile for.
    pub target: String,
    /// The module its children import the renderer's helpers from.
    pub module_source: String,
}

/// A resolved `boundaries` entry.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Boundary {
    pub source: String,
    pub name: String,
    pub target: RenderTarget,
    pub module_source: String,
}

/// One entry of `intrinsics`: lowercase tags a renderer claims, so a JSX tree
/// rooted at one of them builds through that renderer wherever it is written.
#[napi(object)]
#[derive(Debug, Clone, Default)]
pub struct IntrinsicEntry {
    pub tags: Vec<String>,
    /// Also claim a lowercase tag without a hyphen that no renderer names and
    /// the document does not have.
    /// @default false
    pub claim_unknown: Option<bool>,
    /// `"dom"` or `"universal"`.
    pub target: String,
    /// The module the claimed elements import the renderer's helpers from.
    pub module_source: String,
}

/// A resolved `intrinsics` entry.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Intrinsic {
    pub tags: Vec<String>,
    pub claim_unknown: bool,
    pub target: RenderTarget,
    pub module_source: String,
}

/// `autoComputed` and the three component NAME LISTS the deleted Babel plugin
/// took are not here and will not be. Nothing in this compiler could read them —
/// every component and every reactive read resolves by `SymbolId` in P0,
/// and `autoComputed` rewrote statements OUTSIDE JSX, which this pipeline never
/// touches: lowering takes no `Program` and codegen only splices at the sites
/// harvest recorded.
#[napi(object)]
#[derive(Debug, Clone, Default)]
pub struct TransformOptions {
    pub filename: Option<String>,
    pub sourcemap: Option<bool>,
    /// Module source for the renderer's helpers. Under `target: "universal"`
    /// it is the module that exports what `createRenderer` returned.
    /// @default `@barqjs/web`
    pub module_source: Option<String>,
    /// `"dom"` or `"universal"`. `"universal"` compiles for a renderer made
    /// with `@barqjs/universal`'s `createRenderer`, imported from
    /// `moduleSource`. `ssr`, `hydratable` and `interp` are document
    /// concepts, and asking for one of them with it is an error.
    /// @default `"dom"`
    pub target: Option<String>,
    /// Per-file renderer selection: a file matching an entry's `include`
    /// compiles for that entry's target and module, whatever `target`,
    /// `moduleSource`, `ssr` and `hydratable` say for the rest of the build.
    /// The first entry that matches wins.
    pub renderers: Option<Vec<RendererEntry>>,
    /// Components whose children compile for another renderer. A JSX element
    /// whose tag is the import `name` from `source` compiles for the module's
    /// own target, and its children for the entry's `target` and
    /// `moduleSource`. Boundaries nest.
    pub boundaries: Option<Vec<BoundaryEntry>>,
    /// Intrinsic tags a renderer claims. A tree of intrinsic elements outside
    /// every boundary whose root tag one entry claims, and the document does
    /// not have, compiles for that entry's `target` and `moduleSource`.
    pub intrinsics: Option<Vec<IntrinsicEntry>>,
    /// Module source for the helpers every target shares and for the
    /// components and primitives an author imports.
    /// @default `@barqjs/core`
    pub core_source: Option<String>,
    /// Module source for the string backend's helpers.
    /// @default `@barqjs/server`
    pub server_source: Option<String>,
    /// Module source for `createServerFn`.
    /// @default `@barqjs/start`
    pub start_source: Option<String>,
    /// Where the emitted CLIENT stub imports `clientRpc` from. Not the same
    /// module as {@link start_source} — see `DEFAULT_CLIENT_SOURCE`.
    /// @default `@barqjs/start/client`
    pub client_source: Option<String>,
    /// Module source for `Link` and `NavLink`.
    /// @default `@barqjs/router`
    pub router_source: Option<String>,
    /// Module source for `css`, `keyframes` and `globalCss`.
    /// @default `@barqjs/css`
    pub css_source: Option<String>,
    /// Every route pattern in the project, for `BARQ013` to check `<Link to>`
    /// against. The compiler sees ONE module; the route set is a whole-project
    /// fact, so it arrives as an option rather than being discovered.
    ///
    /// Absent (rather than empty) turns the check off, so a project without a
    /// route table does not get a warning on every link it writes.
    pub routes: Option<Vec<String>>,
    /// `"client"` or `"server"`. Picks which half of the program this module is
    /// being compiled for, which is a different question from `ssr`'s backend.
    /// @default `"server"`
    pub env: Option<String>,
    /// Project root. Server-function ids are derived relative to it, so an id
    /// carries no absolute path — RedwoodSDK ships `/src/path.ts#name` verbatim
    /// in its client bundle, which hands an attacker the source tree layout.
    pub root: Option<String>,
    /// Emit the module's server-function exports alongside the code. A side
    /// artefact on the same terms as `ownership` and `addresses`: nothing it
    /// produces reaches lowering, the passes or codegen, so `code` is
    /// byte-identical either way.
    pub server_fns: Option<bool>,
    pub dev: Option<bool>,
    /// Carry names and positions from the source into the output, for the
    /// runtime's development findings: a signal, memo, effect or store is named
    /// after the binding it is declared as, a binding effect after the element
    /// and attribute it writes, and each of them and every component call
    /// carries `file:line:col`, the file relative to `root`. Positions need a
    /// `filename`.
    /// @default the value of `dev`
    pub source_names: Option<bool>,
    pub templates: Option<bool>,
    pub ssr: Option<bool>,
    /// Emit for the reference backend instead of the DOM
    /// backend: the analysed IR is serialised beside the module and
    /// `@barqjs/web/interp` walks it. DEV and test only. Wins over `ssr`,
    /// because the two are different backends over the same IR and asking for
    /// both is a caller bug rather than a blend.
    pub interp: Option<bool>,
    /// Run the source-level diagnostic rules (D1). Defaults to `dev`: they
    /// are advice about reactivity, they are delivered through the dev channels,
    /// and a production build should not pay for analysis nobody reads. Set it
    /// explicitly to run them in CI.
    pub diagnostics: Option<bool>,
    /// Per-code severity, `[[code, category]]`. `category` is one of `suppress`,
    /// `note`, `warning`, `error`. napi has no map type, so this is pairs.
    pub checks: Option<Vec<Vec<String>>>,
    /// Report what this module EXPORTS that another could fold against, and do
    /// it even when the module writes no CSS of its own.
    ///
    /// Off by default, because a normal transform has no use for it: an
    /// integration turns it on only for a file some other file imports from.
    /// @default false
    pub css_exports: Option<bool>,
    /// What this module's imports resolve to, which an integration looked up
    /// and this compiler did not.
    ///
    /// `[specifier, exported name, kind, member, value]`, where `kind` is
    /// `text`, `number`, `group`, `group-number` or `layer` and `member` is the
    /// group key or empty. napi has no map type, so this is tuples.
    ///
    /// An exported name of `*` is never asked for by name: the module asks for
    /// `[specifier, "*"]` for a namespace import or an `export *`, and the
    /// integration answers with every row the other module exports.
    ///
    /// The pass stays a pure function of its inputs: it reads no file, it only
    /// reports which one it would have to (`cssImportsWanted`) and folds what
    /// it is handed. That is what keeps dev and a build identical — a name
    /// resolves to the same value in both, where StyleX's aggregate over every
    /// module does not.
    pub css_imports: Option<Vec<Vec<String>>>,
    /// Every CSS diagnostic is an error, so a call `@barqjs/css`'s runtime
    /// would have to evaluate fails the build instead.
    ///
    /// The point is what it makes provable rather than what it forbids: with
    /// no call falling back, nothing reaches the runtime's object walk, and a
    /// build can drop it. An explicit `checks` entry still wins over this.
    /// @default false
    pub strict_css: Option<bool>,
    /// The category every code takes when `checks` does not name it.
    pub default_category: Option<String>,
    /// Emit the static ownership tree alongside the
    /// code. It is a side artefact: no field it produces reaches lowering, the
    /// passes or codegen, so `code` is byte-identical either way. Off by
    /// default — a production compile does not pay for the extra AST walk.
    pub ownership: Option<bool>,
    /// Emit the compile-time address table alongside the code. A side artefact
    /// on the same terms as `ownership`: nothing it produces reaches lowering,
    /// the passes or codegen, so `code` is byte-identical either way. Its point
    /// is that the DOM and the string backend can be compiled from one source
    /// and their address sets diffed.
    pub addresses: Option<bool>,
    /// Emit for CLAIM-BASED HYDRATION.
    ///
    /// Unlike `ownership` and `addresses` this one DOES change the emitted
    /// module, on both backends, and that is the point: the
    /// string backend writes `<!--[-->` … `<!--]-->` at every hole and
    /// `<!--[k-->` at every range, and the DOM backend walks through `child`
    /// and `sib` — a hydration-only logical index that steps over those ranges
    /// — instead of `.firstChild`/`.nextSibling`.
    ///
    /// Off by default, so a page that is never hydrated pays neither the wire
    /// bytes nor the indirection. H3's falsification procedure is exactly the
    /// diff between the two settings.
    pub hydratable: Option<bool>,
    /// The optimisation level. `0` turns every optimisation off and is the
    /// oracle's reference; anything else is the optimising
    /// path, which is the default. It changes no semantics — `-O0` output is
    /// slower and larger and never different.
    pub optimize: Option<u32>,
    /// Per-pass override on top of `optimize`, `[[name, "on"|"off"]]`. napi has
    /// no map type, so this is pairs. The names are `fold`, `dedup`, `anchor`,
    /// `fuse`, `walk`, `eta`, `hoist`, `splice`, `flow` — one flag per
    /// optimisation, because the -O0/-Ox differential's payoff is that every
    /// optimisation is individually bisectable.
    pub passes: Option<Vec<Vec<String>>>,
}

/// Every key `TransformOptions` reads, in the CAMEL CASE napi converts them to.
///
/// `#[napi(object)]` reads the fields it knows by name and drops the rest, so a
/// typo'd or renamed option is silently ignored and the compile proceeds with
/// the default. That is the worst available failure for this surface: asking
/// for `{ target: "ssr" }` compiles the DOM backend and returns a plausible
/// module, and the mistake is only visible to a reader who already knows what
/// the SSR emission should import. It has cost a wrong backend comparison,
/// which is why the list exists.
///
/// Kept beside the struct deliberately: adding a field without adding it here
/// makes that field unusable, which `options_keys_cover_every_field` catches.
pub const OPTION_KEYS: &[&str] = &[
    "filename",
    "sourcemap",
    "moduleSource",
    "target",
    "renderers",
    "boundaries",
    "intrinsics",
    "coreSource",
    "serverSource",
    "startSource",
    "clientSource",
    "env",
    "root",
    "serverFns",
    "dev",
    "sourceNames",
    "templates",
    "ssr",
    "interp",
    "diagnostics",
    "checks",
    "cssExports",
    "cssImports",
    "strictCss",
    "defaultCategory",
    "ownership",
    "addresses",
    "hydratable",
    "optimize",
    "passes",
    "routerSource",
    "routes",
    "cssSource",
];

/// The message for an option this compiler does not have. Names the nearest
/// known key when there is one, because the overwhelmingly common cause is a
/// spelling rather than an invention.
pub fn unknown_option(key: &str) -> String {
    let lower = key.to_ascii_lowercase();
    let near = OPTION_KEYS.iter().find(|known| {
        let known_lower = known.to_ascii_lowercase();
        known_lower.contains(&lower) || lower.contains(&known_lower)
    });
    match near {
        Some(known) => format!(
            "`{key}` is not a compiler option, so nothing would read it. Did you mean `{known}`?"
        ),
        None => format!("`{key}` is not a compiler option, so nothing would read it."),
    }
}

#[derive(Debug, Clone)]
pub struct ResolvedOptions {
    pub filename: Option<String>,
    pub sourcemap: bool,
    pub module_source: String,
    pub target: RenderTarget,
    /// The document-only options that were asked for together with a
    /// universal `target`, by name. They are switched off and each is
    /// reported, so nothing downstream ever sees the two together.
    pub universal_conflicts: Vec<&'static str>,
    /// A `target` this compiler does not have, reported and treated as `dom`.
    pub unknown_target: Option<String>,
    /// The `boundaries` entries whose target this compiler has.
    pub boundaries: Vec<Boundary>,
    /// The `name` of every `boundaries` entry whose target this compiler does
    /// not have. Each is reported, and its children compile for the target
    /// around them.
    pub unknown_boundary_targets: Vec<String>,
    /// The `intrinsics` entries whose target this compiler has.
    pub intrinsics: Vec<Intrinsic>,
    /// The `target` of every `intrinsics` entry this compiler does not have.
    /// Each is reported, and its tags are claimed by no renderer.
    pub unknown_intrinsic_targets: Vec<String>,
    pub core_source: String,
    pub server_source: String,
    pub start_source: String,
    pub client_source: String,
    pub router_source: String,
    pub css_source: String,
    pub routes: Option<Vec<String>>,
    pub env: Env,
    pub root: Option<String>,
    pub server_fns: bool,
    pub dev: bool,
    pub source_names: bool,
    pub templates: bool,
    pub ssr: bool,
    pub interp: bool,
    pub diagnostics: bool,
    pub ownership: bool,
    pub addresses: bool,
    pub hydratable: bool,
    pub css_exports: bool,
    /// `(specifier, exported name) -> value`, resolved by the integration.
    pub css_imports: Vec<(String, String, ImportedValue)>,
    /// Every CSS diagnostic is an error. Carried on the resolved options as
    /// well as folded into `severities`, because the emission side reads it
    /// too: a strict build has no reason to keep the call it just refused.
    pub strict_css: bool,
    pub opt: Opt,
    /// Pass names the caller asked for that this build does not have. Carried
    /// rather than dropped so `compile` can warn: a knob that silently does
    /// nothing is the shape of lie this option surface already refuses.
    pub unknown_passes: Vec<String>,
    pub severities: crate::diag::Severities,
}

impl Default for ResolvedOptions {
    fn default() -> Self {
        Self {
            filename: None,
            sourcemap: false,
            module_source: DEFAULT_MODULE_SOURCE.to_string(),
            target: RenderTarget::Dom,
            universal_conflicts: Vec::new(),
            unknown_target: None,
            boundaries: Vec::new(),
            unknown_boundary_targets: Vec::new(),
            intrinsics: Vec::new(),
            unknown_intrinsic_targets: Vec::new(),
            core_source: DEFAULT_CORE_SOURCE.to_string(),
            server_source: DEFAULT_SERVER_SOURCE.to_string(),
            start_source: DEFAULT_START_SOURCE.to_string(),
            client_source: DEFAULT_CLIENT_SOURCE.to_string(),
            router_source: DEFAULT_ROUTER_SOURCE.to_string(),
            css_source: DEFAULT_CSS_SOURCE.to_string(),
            routes: None,
            env: Env::Server,
            root: None,
            server_fns: false,
            dev: false,
            source_names: false,
            templates: true,
            ssr: false,
            interp: false,
            diagnostics: false,
            ownership: false,
            addresses: false,
            hydratable: false,
            css_exports: false,
            css_imports: Vec::new(),
            strict_css: false,
            opt: Opt::ALL,
            unknown_passes: Vec::new(),
            severities: crate::diag::Severities::default(),
        }
    }
}

impl ResolvedOptions {
    pub fn with_filename(filename: impl Into<String>) -> Self {
        Self { filename: Some(filename.into()), ..Self::default() }
    }

    /// The same options with every optimisation off — the -O0 reference build of
    /// this exact input.
    pub fn at_o0(self) -> Self {
        Self { opt: Opt::NONE, ..self }
    }
}

impl TransformOptions {
    pub fn resolve(self) -> ResolvedOptions {
        let dev = self.dev.unwrap_or(false);
        let checks: Vec<(String, String)> = self
            .checks
            .unwrap_or_default()
            .into_iter()
            .filter(|pair| pair.len() == 2)
            .map(|pair| {
                let mut pair = pair.into_iter();
                (pair.next().unwrap_or_default(), pair.next().unwrap_or_default())
            })
            .collect();
        let strict_css = self.strict_css.unwrap_or(false);
        let mut opt = Opt::level(self.optimize.unwrap_or(1));
        let mut unknown_passes = Vec::new();
        for pair in self.passes.unwrap_or_default() {
            let (Some(name), Some(state)) = (pair.first(), pair.get(1)) else { continue };
            if !opt.set(name, matches!(state.as_str(), "on" | "true" | "1")) {
                unknown_passes.push(name.clone());
            }
        }
        let mut module_source =
            self.module_source.unwrap_or_else(|| DEFAULT_MODULE_SOURCE.to_string());
        let mut unknown_target = None;
        let mut target = match self.target.as_deref() {
            None => RenderTarget::Dom,
            Some(text) => RenderTarget::parse(text).unwrap_or_else(|| {
                unknown_target = Some(text.to_string());
                RenderTarget::Dom
            }),
        };
        let mut ssr = self.ssr.unwrap_or(false);
        let mut hydratable = self.hydratable.unwrap_or(false);
        let mut interp = self.interp.unwrap_or(false);
        let chosen = self.filename.as_deref().and_then(|filename| {
            let entries = self.renderers.as_deref()?;
            entries.iter().find(|entry| renderer_matches(entry, filename, self.root.as_deref()))
        });
        let mut universal_conflicts = Vec::new();
        if let Some(entry) = chosen {
            target = match entry.target.as_deref() {
                None => RenderTarget::Universal,
                Some(text) => RenderTarget::parse(text).unwrap_or_else(|| {
                    unknown_target = Some(text.to_string());
                    RenderTarget::Dom
                }),
            };
            if let Some(source) = &entry.module_source {
                module_source = source.clone();
            }
            // The rest of the build's document options describe the document
            // half of it. A file an entry gives to another renderer is not in
            // that half, so they do not apply to it rather than conflict.
            if target == RenderTarget::Universal {
                (ssr, hydratable, interp) = (false, false, false);
            }
        } else if target == RenderTarget::Universal {
            for (asked, name) in
                [(&mut ssr, "ssr"), (&mut hydratable, "hydratable"), (&mut interp, "interp")]
            {
                if std::mem::take(asked) {
                    universal_conflicts.push(name);
                }
            }
        }
        let mut boundaries = Vec::new();
        let mut unknown_boundary_targets = Vec::new();
        for entry in self.boundaries.unwrap_or_default() {
            match RenderTarget::parse(&entry.target) {
                Some(target) => boundaries.push(Boundary {
                    source: entry.source,
                    name: entry.name,
                    target,
                    module_source: entry.module_source,
                }),
                None => unknown_boundary_targets.push(entry.name),
            }
        }
        let mut intrinsics = Vec::new();
        let mut unknown_intrinsic_targets = Vec::new();
        for entry in self.intrinsics.unwrap_or_default() {
            match RenderTarget::parse(&entry.target) {
                Some(target) => intrinsics.push(Intrinsic {
                    tags: entry.tags,
                    claim_unknown: entry.claim_unknown.unwrap_or(false),
                    target,
                    module_source: entry.module_source,
                }),
                None => unknown_intrinsic_targets.push(entry.target),
            }
        }
        ResolvedOptions {
            filename: self.filename,
            sourcemap: self.sourcemap.unwrap_or(false),
            module_source,
            target,
            universal_conflicts,
            unknown_target,
            boundaries,
            unknown_boundary_targets,
            intrinsics,
            unknown_intrinsic_targets,
            core_source: self.core_source.unwrap_or_else(|| DEFAULT_CORE_SOURCE.to_string()),
            server_source: self.server_source.unwrap_or_else(|| DEFAULT_SERVER_SOURCE.to_string()),
            start_source: self.start_source.unwrap_or_else(|| DEFAULT_START_SOURCE.to_string()),
            client_source: self.client_source.unwrap_or_else(|| DEFAULT_CLIENT_SOURCE.to_string()),
            router_source: self.router_source.unwrap_or_else(|| DEFAULT_ROUTER_SOURCE.to_string()),
            css_source: self.css_source.unwrap_or_else(|| DEFAULT_CSS_SOURCE.to_string()),
            routes: self.routes,
            env: self.env.as_deref().and_then(Env::parse).unwrap_or(Env::Server),
            root: self.root,
            server_fns: self.server_fns.unwrap_or(false),
            dev,
            source_names: self.source_names.unwrap_or(dev),
            templates: self.templates.unwrap_or(true),
            ssr,
            interp,
            diagnostics: self.diagnostics.unwrap_or(dev),
            ownership: self.ownership.unwrap_or(false),
            addresses: self.addresses.unwrap_or(false),
            hydratable,
            css_exports: self.css_exports.unwrap_or(false),
            css_imports: ImportedValue::parse(self.css_imports.unwrap_or_default()),
            strict_css,
            opt,
            unknown_passes,
            severities: crate::diag::Severities::with_strict_css(
                &checks,
                self.default_category.as_deref(),
                strict_css,
            ),
        }
    }
}

/// Whether `filename` is one of `entry`'s files.
fn renderer_matches(entry: &RendererEntry, filename: &str, root: Option<&str>) -> bool {
    let path = filename.split_once('?').map_or(filename, |(path, _)| path).replace('\\', "/");
    let relative = root.and_then(|root| {
        let root = root.replace('\\', "/");
        path.strip_prefix(root.trim_end_matches('/'))
            .map(|rest| rest.trim_start_matches('/').to_string())
    });
    entry.include.iter().any(|pattern| {
        let pattern = pattern.replace('\\', "/");
        let pattern = pattern.strip_prefix("./").unwrap_or(&pattern);
        let candidates = std::iter::once(path.as_str()).chain(relative.as_deref());
        candidates.into_iter().any(|candidate| {
            if pattern.starts_with('/') {
                return glob(pattern.as_bytes(), candidate.as_bytes());
            }
            // Relative: at the start of the path or after any `/` in it.
            glob(pattern.as_bytes(), candidate.as_bytes())
                || candidate
                    .match_indices('/')
                    .any(|(at, _)| glob(pattern.as_bytes(), &candidate.as_bytes()[at + 1..]))
        })
    })
}

/// `*` matches within one path segment, `**` across them, `?` one character
/// that is not `/`. A `**/` may match no directory at all.
///
/// Linear-time DP over pattern tokens × text bytes so crafted `**` patterns
/// cannot trigger exponential backtracking.
fn glob(pattern: &[u8], text: &[u8]) -> bool {
    #[derive(Clone, Copy)]
    enum Tok {
        DoubleSlash, // `**/`
        Double,      // `**`
        Star,        // `*`
        Question,    // `?`
        Byte(u8),
    }
    let mut tokens = Vec::with_capacity(pattern.len());
    let mut i = 0;
    while i < pattern.len() {
        if i + 2 < pattern.len()
            && pattern[i] == b'*'
            && pattern[i + 1] == b'*'
            && pattern[i + 2] == b'/'
        {
            tokens.push(Tok::DoubleSlash);
            i += 3;
        } else if i + 1 < pattern.len() && pattern[i] == b'*' && pattern[i + 1] == b'*' {
            tokens.push(Tok::Double);
            i += 2;
        } else if pattern[i] == b'*' {
            tokens.push(Tok::Star);
            i += 1;
        } else if pattern[i] == b'?' {
            tokens.push(Tok::Question);
            i += 1;
        } else {
            tokens.push(Tok::Byte(pattern[i]));
            i += 1;
        }
    }

    let n = text.len();
    let mut dp = vec![false; n + 1];
    dp[0] = true;
    let mut next = vec![false; n + 1];
    for tok in tokens {
        next.fill(false);
        match tok {
            Tok::DoubleSlash => {
                // Match zero directories (stay at j) or advance past any `/` at or after a reachable j.
                let mut active = false;
                for j in 0..=n {
                    if dp[j] {
                        next[j] = true;
                        active = true;
                    }
                    if active && j < n && text[j] == b'/' {
                        next[j + 1] = true;
                    }
                }
            }
            Tok::Double => {
                let mut active = false;
                for j in 0..=n {
                    if dp[j] {
                        active = true;
                    }
                    if active {
                        next[j] = true;
                    }
                }
            }
            Tok::Star => {
                let mut active = false;
                for j in 0..=n {
                    if dp[j] {
                        active = true;
                    }
                    if active {
                        next[j] = true;
                    }
                    if j < n && text[j] == b'/' {
                        active = false;
                    }
                }
            }
            Tok::Question => {
                for j in 0..n {
                    if dp[j] && text[j] != b'/' {
                        next[j + 1] = true;
                    }
                }
            }
            Tok::Byte(expected) => {
                for j in 0..n {
                    if dp[j] && text[j] == expected {
                        next[j + 1] = true;
                    }
                }
            }
        }
        std::mem::swap(&mut dp, &mut next);
    }
    dp[n]
}

#[cfg(test)]
mod tests {
    /// `OPTION_KEYS` is hand-written beside a `#[napi(object)]` struct, so the
    /// one way it rots is a field added without a key. That field would then be
    /// REJECTED at the boundary — the failure is loud rather than silent, but it
    /// makes the option unusable, so it is worth a test rather than a comment.
    ///
    /// The struct's field names are snake_case and napi converts them to camel,
    /// so the comparison is done on a normalised form.
    #[test]
    fn options_keys_cover_every_field() {
        fn camel(field: &str) -> String {
            let mut out = String::new();
            let mut upper = false;
            for ch in field.chars() {
                if ch == '_' {
                    upper = true;
                } else if upper {
                    out.push(ch.to_ascii_uppercase());
                    upper = false;
                } else {
                    out.push(ch);
                }
            }
            out
        }

        // Read the field list off the struct's own source rather than repeating
        // it: a list repeated twice in one file is two lists.
        let source = include_str!("options.rs");
        let start =
            source.find("pub struct TransformOptions {").expect("TransformOptions declaration");
        // Past the declaration line itself, or `struct TransformOptions {` parses
        // as a field named `struct`.
        let body = &source[start + "pub struct TransformOptions {".len()..];
        let end = body.find("\n}").expect("end of TransformOptions");
        let fields: Vec<String> = body[..end]
            .lines()
            .filter_map(|line| {
                let line = line.trim();
                let rest = line.strip_prefix("pub ")?;
                let name = rest.split(':').next()?;
                Some(camel(name))
            })
            .collect();

        assert!(!fields.is_empty(), "parsed no fields off TransformOptions");
        for field in &fields {
            assert!(
                OPTION_KEYS.contains(&field.as_str()),
                "TransformOptions has `{field}` and OPTION_KEYS does not, so passing it would be \
                 rejected at the boundary and the option would be unusable"
            );
        }
        for key in OPTION_KEYS {
            assert!(
                fields.iter().any(|field| field == key),
                "OPTION_KEYS names `{key}` and TransformOptions has no such field"
            );
        }
    }

    #[test]
    fn unknown_option_names_the_nearest_key() {
        // A name nothing here is close enough to guess from.
        assert_eq!(
            unknown_option("backend"),
            "`backend` is not a compiler option, so nothing would read it."
        );
        // A spelling, which is the common case.
        assert!(unknown_option("Hydratable").contains("Did you mean `hydratable`?"));
        assert!(unknown_option("sourcemaps").contains("Did you mean `sourcemap`?"));
    }

    use super::*;

    #[test]
    fn empty_options_resolve_to_documented_defaults() {
        let resolved = TransformOptions::default().resolve();
        assert!(resolved.templates);
        assert!(!resolved.dev);
        assert!(!resolved.ssr);
        assert!(!resolved.interp);
        assert!(!resolved.sourcemap);
        assert_eq!(resolved.module_source, "@barqjs/web");
        assert_eq!(resolved.target, RenderTarget::Dom);
        assert!(resolved.universal_conflicts.is_empty());
        assert_eq!(resolved.core_source, "@barqjs/core");
        assert_eq!(resolved.server_source, "@barqjs/server");
        assert_eq!(resolved.start_source, "@barqjs/start");
        // The stub points at the CLIENT subpath, which is the whole point of it
        // being a separate option: the index drags `node:async_hooks`.
        assert_eq!(resolved.client_source, "@barqjs/start/client");
        assert_eq!(resolved.env, Env::Server);
        assert!(!resolved.server_fns);
        assert!(resolved.filename.is_none());
        assert!(!resolved.ownership);
        assert!(!resolved.addresses);
        // A page that is never hydrated pays neither the wire bytes nor the
        // indirection, so this one has to be asked for.
        assert!(!resolved.hydratable);
        // The default is the optimising path, so an existing caller that never
        // heard of the axis gets exactly the bytes it always got.
        assert_eq!(resolved.opt, Opt::ALL);
        assert!(resolved.unknown_passes.is_empty());
    }

    #[test]
    fn a_universal_target_switches_the_document_options_off_and_names_each() {
        let resolved = TransformOptions {
            target: Some("universal".into()),
            ssr: Some(true),
            hydratable: Some(true),
            interp: Some(true),
            ..TransformOptions::default()
        }
        .resolve();
        assert_eq!(resolved.target, RenderTarget::Universal);
        assert_eq!(resolved.universal_conflicts, vec!["ssr", "hydratable", "interp"]);
        assert!(!resolved.ssr && !resolved.hydratable && !resolved.interp);

        let unknown =
            TransformOptions { target: Some("canvas".into()), ..TransformOptions::default() }
                .resolve();
        assert_eq!(unknown.target, RenderTarget::Dom);
        assert_eq!(unknown.unknown_target.as_deref(), Some("canvas"));
    }

    fn with_renderers(filename: &str, root: Option<&str>) -> ResolvedOptions {
        TransformOptions {
            filename: Some(filename.into()),
            root: root.map(Into::into),
            ssr: Some(true),
            hydratable: Some(true),
            renderers: Some(vec![
                RendererEntry {
                    include: vec!["src/scene/**/*.tsx".into()],
                    target: None,
                    module_source: Some("/src/scene/renderer.ts".into()),
                },
                RendererEntry {
                    include: vec!["/abs/only/*.tsx".into(), "panel.tsx".into()],
                    target: Some("universal".into()),
                    module_source: None,
                },
            ]),
            ..TransformOptions::default()
        }
        .resolve()
    }

    #[test]
    fn a_file_a_renderer_entry_matches_compiles_for_that_renderer() {
        let matched = with_renderers("/home/salama/app/src/scene/deep/box.tsx?v=1", None);
        assert_eq!(matched.target, RenderTarget::Universal);
        assert_eq!(matched.module_source, "/src/scene/renderer.ts");
        // The document options describe the rest of the build, so they do not
        // apply here rather than conflict.
        assert!(!matched.ssr && !matched.hydratable);
        assert!(matched.universal_conflicts.is_empty());

        let rooted = with_renderers("/home/salama/app/src/scene/box.tsx", Some("/home/salama/app"));
        assert_eq!(rooted.target, RenderTarget::Universal);

        let second = with_renderers("/home/salama/app/ui/panel.tsx", None);
        assert_eq!(second.target, RenderTarget::Universal);
        assert_eq!(second.module_source, "@barqjs/web");

        let anchored = with_renderers("/abs/only/a.tsx", None);
        assert_eq!(anchored.target, RenderTarget::Universal);
        let nested = with_renderers("/abs/only/deeper/a.tsx", None);
        assert_eq!(nested.target, RenderTarget::Dom);

        let unmatched = with_renderers("/home/salama/app/src/page.tsx", None);
        assert_eq!(unmatched.target, RenderTarget::Dom);
        assert_eq!(unmatched.module_source, "@barqjs/web");
        assert!(unmatched.ssr && unmatched.hydratable);
    }

    #[test]
    fn a_boundary_entry_resolves_and_an_unknown_target_is_named() {
        let entry = |name: &str, target: &str| BoundaryEntry {
            source: "@barqjs/three".into(),
            name: name.into(),
            target: target.into(),
            module_source: "@barqjs/three/renderer".into(),
        };
        let resolved = TransformOptions {
            boundaries: Some(vec![entry("Canvas", "universal"), entry("Html", "canvas")]),
            ..TransformOptions::default()
        }
        .resolve();
        assert_eq!(
            resolved.boundaries,
            vec![Boundary {
                source: "@barqjs/three".into(),
                name: "Canvas".into(),
                target: RenderTarget::Universal,
                module_source: "@barqjs/three/renderer".into(),
            }]
        );
        assert_eq!(resolved.unknown_boundary_targets, vec!["Html".to_string()]);
        assert_eq!(resolved.target, RenderTarget::Dom);
    }

    #[test]
    fn globs_keep_a_star_inside_one_segment() {
        assert!(glob(b"src/*.tsx", b"src/a.tsx"));
        assert!(!glob(b"src/*.tsx", b"src/a/b.tsx"));
        assert!(glob(b"src/**/*.tsx", b"src/a.tsx"));
        assert!(glob(b"src/**/*.tsx", b"src/a/b/c.tsx"));
        assert!(glob(b"src/**", b"src/a/b"));
        assert!(glob(b"a?c", b"abc"));
        assert!(!glob(b"a?c", b"a/c"));
        assert!(!glob(b"src/*.tsx", b"src/a.ts"));
    }

    #[test]
    fn optimize_zero_turns_every_knob_off_and_nothing_else_does() {
        let resolved =
            TransformOptions { optimize: Some(0), ..TransformOptions::default() }.resolve();
        assert_eq!(resolved.opt, Opt::NONE);
        let resolved =
            TransformOptions { optimize: Some(1), ..TransformOptions::default() }.resolve();
        assert_eq!(resolved.opt, Opt::ALL);
    }

    /// The differential's payoff is that every optimisation is bisectable by flipping ONE
    /// flag, which only holds if each name reaches its own field and no other.
    #[test]
    fn every_named_pass_is_individually_flippable_in_both_directions() {
        for name in Opt::NAMES {
            let mut off = Opt::ALL;
            assert!(off.set(name, false), "{name} is in NAMES but `set` refuses it");
            let mut on = Opt::NONE;
            assert!(on.set(name, true));

            let flipped = Opt::NAMES.iter().filter(|other| {
                let (mut a, mut b) = (Opt::ALL, Opt::NONE);
                a.set(other, false);
                b.set(other, true);
                a == off && b == on
            });
            assert_eq!(flipped.count(), 1, "{name} does not have a field to itself");
        }
    }

    #[test]
    fn a_pass_override_wins_over_the_level_and_a_typo_is_reported() {
        let resolved = TransformOptions {
            optimize: Some(0),
            passes: Some(vec![
                vec!["dedup".into(), "on".into()],
                vec!["tempaltes".into(), "off".into()],
            ]),
            ..TransformOptions::default()
        }
        .resolve();
        assert_eq!(resolved.opt, Opt { dedup: true, ..Opt::NONE });
        assert_eq!(resolved.unknown_passes, vec!["tempaltes".to_string()]);
    }

    /// Every option this surface advertises has to reach a decision the compiler
    /// actually makes. `autoComputed` and the three component name lists did
    /// not, and were removed rather than left as a lie the Vite plugin forwards.
    #[test]
    fn explicit_false_is_not_overwritten_by_the_default() {
        let resolved =
            TransformOptions { templates: Some(false), ..TransformOptions::default() }.resolve();
        assert!(!resolved.templates);
        let resolved =
            TransformOptions { dev: Some(true), ..TransformOptions::default() }.resolve();
        assert!(resolved.dev);
    }
}

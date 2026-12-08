import { Show, createSignal, onCleanup, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { type Customisable, IconButton, type SourceLocation, Status, parts } from "@barqjs/arc";
import {
  arcLayer as arc,
  bg,
  control,
  edge,
  gap,
  layout,
  panel,
  rhythm,
  space,
  surface,
  type,
} from "@barqjs/arc/style";
import { ArrowLeft } from "@barqjs/lucide/icons/arrow-left";
import { ArrowRight } from "@barqjs/lucide/icons/arrow-right";
import { ExternalLink } from "@barqjs/lucide/icons/external-link";
import { RotateCw } from "@barqjs/lucide/icons/rotate-cw";
import { NativeSelect, NativeSelectOption } from "@barqjs/ui/native-select";
import { Spinner } from "@barqjs/ui/spinner";
import { isServer } from "@barqjs/web";
import type { Problem } from "@barqjs/arc-workbench";

import { type PreviewConsole, previewConsole } from "./console.ts";
import { PREVIEW_SANDBOX, hostPreview } from "./host.ts";
import { PreviewOverlay, type PreviewOverlayMessages } from "./overlay.tsx";
import type { NavigateMessage } from "./protocol.ts";
import type { PreviewServer } from "./server.ts";
import {
  SRCDOC_SANDBOX,
  buildSrcdocHtml,
  createSrcdocToken,
  hasCrossOriginPreview,
  hostSrcdocPreview,
  rewriteSrcdocSpecifiers,
} from "./srcdoc.ts";
import { extensionOf, splitUrl } from "./files.ts";

export interface PreviewMessages {
  preview: string;
  back: string;
  forward: string;
  reload: string;
  address: string;
  openInNewTab: string;
  device: string;
  fill: string;
  width: (pixels: number) => string;
  building: string;
  running: string;
  errors: (count: number) => string;
  warnings: (count: number) => string;
}

export const PREVIEW_ENGLISH: PreviewMessages = {
  preview: "Preview",
  back: "Back",
  forward: "Forward",
  reload: "Reload",
  address: "Address",
  openInNewTab: "Open in a new tab",
  device: "Width",
  fill: "Fill",
  width: (pixels) => `${String(pixels)} px`,
  building: "Building",
  running: "Running",
  errors: (count) => (count === 1 ? "1 error" : `${String(count)} errors`),
  warnings: (count) => (count === 1 ? "1 warning" : `${String(count)} warnings`),
};

interface HotCssEntry {
  path: string;
  text: string;
}

/** The widths the preview can be drawn at besides the room it has. */
export const PREVIEW_WIDTHS: readonly number[] = [390, 768, 1280];

export const previewFrameStyles = variants({
  slots: {
    root: arc(layout.column, layout.minZero, layout.minZeroBlock, bg.page, { height: "100%" }),
    // The editor's tab strip beside it is this tall and this colour, so the
    // two bars read as one line across the split.
    bar: arc(panel.bar, surface.sunken, {
      gap: rhythm.gap,
      paddingInline: rhythm.edge,
    }),
    address: arc(control.filter, type.sm),
    device: arc(layout.noShrink),
    // The dot says how the preview is; its word stays in the bar's quiet text
    // rather than a second thing in the status's colour.
    status: arc(layout.row, gap[1], layout.noShrink, type.meta, {
      paddingInline: space.x1,
      "& [data-slot=status]": {
        color: "inherit",
        fontSize: "inherit",
        fontWeight: "var(--font-weight-normal)",
      },
    }),
    stage: arc(
      layout.grow,
      layout.minZeroBlock,
      layout.rowStretch,
      layout.scrollBlock,
      layout.relative,
      { justifyContent: "center" },
    ),
    frame: arc(edge.none, {
      display: "block",
      width: "var(--preview-width, 100%)",
      maxWidth: "100%",
      height: "100%",
    }),
  },
});

type Slots = ReturnType<typeof previewFrameStyles>;

export interface PreviewFrameProps extends Customisable<Slots> {
  server: PreviewServer;
  /**
   * Optional dedicated preview origin serving `@barqjs/arc-playground/origin`
   * (`http://127.0.0.1:4701`, `https://preview.example.com`). When omitted,
   * empty, or same-origin, falls back automatically to strict opaque-origin
   * `srcdoc` sandboxing so previews work out of the box on static hosts.
   */
  origin?: string;
  /** Where the preview starts. @default "/" */
  path?: string;
  /** The preview's address changed. */
  onLocation?: (path: string) => void;
  /**
   * Where the page's console, its workers' and its errors go: a
   * `previewConsole` shown by a `PreviewConsoleView`. Without one the frame
   * keeps its own, for the overlay alone.
   */
  console?: PreviewConsole;
  /** Draws the build's errors and the page's uncaught errors over the page. @default true */
  overlay?: boolean;
  /** A file and line the overlay names was chosen: show it in the editor. */
  onOpenLocation?: (location: SourceLocation) => void;
  messages?: Partial<PreviewMessages>;
  overlayMessages?: Partial<PreviewOverlayMessages>;
}

/**
 * The running app, on its own origin, with a browser's bar: back, forward,
 * reload, its address, its width, and opening it in a tab of its own.
 *
 * ```tsx
 * const server = previewServer({ fs, imports, wasmURL });
 * <PreviewFrame server={server} origin="http://127.0.0.1:4701" />
 * ```
 *
 * The page is an ordinary page at an ordinary URL on the preview origin, so
 * `history.pushState`, `import.meta.url`, workers, wasm and assets behave as
 * on a dev server, and nothing in it can reach this page. Each build the
 * server serves updates it in place, as Vite's dev server does: a stylesheet
 * swapped, the changed modules imported again where a module accepts them,
 * React components refreshed with their state kept; otherwise it reloads at
 * the address it is on, its console kept. A build that does not compile
 * leaves it as it is, with its errors drawn over it, and an update that takes
 * clears the errors drawn.
 *
 * The page's console, its workers' and its uncaught errors go to `console`,
 * and an uncaught error is drawn over the page, its stack traced to the
 * workspace. A preview opened in a tab of its own draws its errors itself.
 *
 * A page can hold any number of frames, of one server or of several: each
 * answers its own frame and the tabs it opened, with its own console.
 */
export function PreviewFrame(props: PreviewFrameProps) {
  function messages(): PreviewMessages {
    return { ...PREVIEW_ENGLISH, ...props.messages };
  }
  const rawOrigin = untrack(() => props.origin);
  const crossOrigin = hasCrossOriginPreview(rawOrigin);
  const origin = crossOrigin ? new URL(rawOrigin!).origin : "https://preview.barq.invalid";
  const start = untrack(() => props.path ?? "/");
  const [address, setAddress] = createSignal(start);
  const [draft, setDraft] = createSignal<string | undefined>(undefined);
  const [width, setWidth] = createSignal<number | undefined>(undefined);
  const [hiddenProblems, setHiddenProblems] = createSignal<readonly Problem[] | undefined>(
    undefined,
  );
  const [srcdoc, setSrcdoc] = createSignal<string>("");
  const previewStorage = new Map<string, string>();
  let srcdocToken = createSrcdocToken();
  let frame: HTMLIFrameElement | undefined;
  /** The tabs this frame opened, which its host answers beside the frame. */
  const tabs = new Set<Window>();

  function cls(): Slots {
    return parts(previewFrameStyles(), props.classes);
  }

  function refreshSrcdoc(): void {
    const snap = untrack(() => props.server.snapshot());
    if (snap === undefined) return;
    srcdocToken = createSrcdocToken();
    setSrcdoc(
      buildSrcdocHtml(snap, srcdocToken, untrack(address), {
        storage: Object.fromEntries(previewStorage),
      }),
    );
  }

  function tell(message: NavigateMessage): void {
    if (!crossOrigin) {
      if (message.action === "reload") {
        refreshSrcdoc();
        return;
      }
      frame?.contentWindow?.postMessage({ ...message, token: srcdocToken }, "*");
      return;
    }
    frame?.contentWindow?.postMessage(message, origin);
  }

  const own =
    untrack(() => props.console) === undefined && !isServer
      ? previewConsole({ server: untrack(() => props.server), origin })
      : undefined;
  if (own !== undefined) onCleanup(() => own.dispose());
  function sink(): PreviewConsole | undefined {
    return props.console ?? own;
  }

  if (!isServer) {
    if (crossOrigin) {
      onCleanup(
        hostPreview({
          server: untrack(() => props.server),
          origin,
          owns(page) {
            for (const tab of tabs) if (tab.closed) tabs.delete(tab);
            return page === frame?.contentWindow || tabs.has(page);
          },
          onSession(session) {
            const shown = session.page === frame?.contentWindow ? "frame" : "tab";
            untrack(sink)?.attach(session, shown);
            if (shown === "frame") {
              session.listen((event) => {
                if (event.type === "hot" && event.status === "updated") untrack(sink)?.dismiss();
              });
            }
          },
          onNetwork(event) {
            untrack(sink)?.record(event);
          },
          onLocation(url, _kind, page) {
            if (page !== frame?.contentWindow) return;
            setAddress(url);
            props.onLocation?.(url);
          },
        }),
      );
    } else {
      onCleanup(
        hostSrcdocPreview({
          server: untrack(() => props.server),
          getFrame: () => frame,
          getToken: () => srcdocToken,
          onSession(session) {
            untrack(sink)?.attach(session, "frame");
          },
          onNetwork(event) {
            untrack(sink)?.record(event);
          },
          onLocation(url) {
            setAddress(url);
            props.onLocation?.(url);
          },
          onStorage(op, key, value) {
            if (op === "clear") previewStorage.clear();
            else if (op === "remove" && key !== undefined) previewStorage.delete(key);
            else if (op === "set" && key !== undefined && value !== undefined) {
              previewStorage.set(key, value);
            }
          },
        }),
      );
      onCleanup(
        untrack(() => props.server).onUpdate((update) => {
          const snap = untrack(() => props.server.snapshot());
          if (snap === undefined) return;
          if (untrack(srcdoc) === "" || update.reload !== undefined || update.files.length === 0) {
            refreshSrcdoc();
            return;
          }
          // Apply CSS and self-accepting provider modules (e.g. virtual:pactbox/wallet)
          // in place without reloading the iframe or losing app/wallet state.
          const hotCss: HotCssEntry[] = [];
          const hotModules: string[] = [];
          let canHotApply = true;
          for (const url of update.files) {
            const path = splitUrl(url).path;
            const served = snap.files.get(path);
            if (served === undefined) {
              canHotApply = false;
              break;
            }
            if (extensionOf(path) === "css" && served.text !== undefined) {
              hotCss.push({ path, text: served.text });
              continue;
            }
            const importers = update.importers[url] ?? [];
            const selfAccepts =
              served.module !== undefined &&
              /import\.meta\.hot\??\.accept\(\s*\)/.test(served.module);
            if (selfAccepts && importers.length === 0 && served.module !== undefined) {
              hotModules.push(rewriteSrcdocSpecifiers(served.module, `/${path}`));
              continue;
            }
            canHotApply = false;
            break;
          }
          if (canHotApply && frame?.contentWindow !== null && frame?.contentWindow !== undefined) {
            frame.contentWindow.postMessage(
              {
                type: "barq-preview:srcdoc-hot",
                token: srcdocToken,
                css: hotCss,
                modules: hotModules,
              },
              "*",
            );
            return;
          }
          refreshSrcdoc();
        }),
      );
      if (untrack(() => props.server.snapshot()) !== undefined) {
        refreshSrcdoc();
      }
    }
  }

  function go(path: string): void {
    const target = path.startsWith("/") ? path : `/${path}`;
    setDraft(undefined);
    tell({ type: "barq-preview:navigate", action: "go", url: target });
  }

  function status() {
    const now = props.server.status();
    if (now.state === "building") {
      return (
        <>
          <span aria-hidden="true">
            <Spinner />
          </span>
          {messages().building}
        </>
      );
    }
    const errors = now.problems.filter((problem) => problem.severity === "error").length;
    const warnings = now.problems.filter((problem) => problem.severity === "warning").length;
    return (
      <>
        <Show
          when={now.state === "failed"}
          fallback={<Status tone="success">{messages().running}</Status>}
        >
          <Status tone="danger">{messages().errors(errors)}</Status>
        </Show>
        <Show when={warnings > 0}>
          <Status tone="warning">{messages().warnings(warnings)}</Status>
        </Show>
      </>
    );
  }

  return (
    <section
      class={arc(cls().root, props.class, props.className)}
      data-slot="preview-frame"
      aria-label={messages().preview}
    >
      <div class={cls().bar} role="toolbar" aria-label={messages().preview}>
        <IconButton
          label={messages().back}
          size="xs"
          onPress={() => tell({ type: "barq-preview:navigate", action: "back" })}
        >
          <ArrowLeft />
        </IconButton>
        <IconButton
          label={messages().forward}
          size="xs"
          onPress={() => tell({ type: "barq-preview:navigate", action: "forward" })}
        >
          <ArrowRight />
        </IconButton>
        <IconButton
          label={messages().reload}
          size="xs"
          onPress={() => tell({ type: "barq-preview:navigate", action: "reload" })}
        >
          <RotateCw />
        </IconButton>
        <input
          class={cls().address}
          data-slot="preview-address"
          aria-label={messages().address}
          spellcheck={false}
          autocomplete="off"
          value={draft() ?? address()}
          onInput={(event: Event) => setDraft((event.currentTarget as HTMLInputElement).value)}
          onKeyDown={(event: KeyboardEvent) => {
            if (event.key === "Enter") go(draft() ?? address());
            else if (event.key === "Escape") setDraft(undefined);
          }}
        />
        <NativeSelect
          size="xs"
          class={cls().device}
          aria-label={messages().device}
          value={String(width() ?? "")}
          onChange={(event: Event) => {
            const value = (event.currentTarget as HTMLSelectElement).value;
            setWidth(value === "" ? undefined : Number(value));
          }}
        >
          <NativeSelectOption value="">{messages().fill}</NativeSelectOption>
          {PREVIEW_WIDTHS.map((pixels) => (
            <NativeSelectOption value={String(pixels)}>
              {messages().width(pixels)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <span class={cls().status} data-slot="preview-status" role="status">
          {status()}
        </span>
        <Show when={crossOrigin}>
          <IconButton
            label={messages().openInNewTab}
            size="xs"
            onPress={() => {
              const tab = window.open(origin + address(), "_blank");
              if (tab !== null) tabs.add(tab);
            }}
          >
            <ExternalLink />
          </IconButton>
        </Show>
      </div>
      <div class={cls().stage}>
        <Show when={!isServer}>
          {crossOrigin ? (
            <iframe
              ref={(element: HTMLIFrameElement) => {
                frame = element;
              }}
              class={cls().frame}
              data-slot="preview-page"
              title={messages().preview}
              src={origin + start}
              sandbox={PREVIEW_SANDBOX}
              allow="clipboard-write"
              style={
                width() === undefined ? undefined : { "--preview-width": `${String(width())}px` }
              }
            />
          ) : (
            <iframe
              ref={(element: HTMLIFrameElement) => {
                frame = element;
              }}
              class={cls().frame}
              data-slot="preview-page"
              title={messages().preview}
              srcdoc={srcdoc()}
              sandbox={SRCDOC_SANDBOX}
              allow="clipboard-write"
              style={
                width() === undefined ? undefined : { "--preview-width": `${String(width())}px` }
              }
            />
          )}
        </Show>
        <Show when={props.overlay !== false && sink() !== undefined}>
          <PreviewOverlay
            problems={
              props.server.status().state === "failed" &&
              props.server.status().problems !== hiddenProblems()
                ? props.server.status().problems
                : []
            }
            exceptions={sink()?.exceptions() ?? []}
            source={(uri) => props.server.fs.read(uri)}
            onOpenLocation={props.onOpenLocation}
            onDismiss={() => {
              setHiddenProblems(props.server.status().problems);
              sink()?.dismiss();
            }}
            messages={props.overlayMessages}
          />
        </Show>
      </div>
    </section>
  );
}

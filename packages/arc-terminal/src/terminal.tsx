import { variants } from "@barqjs/css";
import { Show, createEffect, createSignal, onCleanup, onSettled, untrack } from "@barqjs/core";
import { isServer } from "@barqjs/web";
import "@wterm/dom/src/terminal.css";
import { WTerm } from "@wterm/dom";

import { type Customisable, parts } from "@barqjs/arc";
import { arcLayer as arc, layout } from "@barqjs/arc/style";
import { applyWtermTheme, observeArcTerminalTheme, readArcTerminalTheme } from "./theme.ts";
import type {
  TerminalBackend,
  TerminalController,
  TerminalDimensions,
  TerminalIO,
  TerminalTheme,
} from "./types.ts";

export const terminalStyles = variants({
  slots: {
    root: arc(layout.column, layout.growAuto, layout.minZeroBlock, {
      position: "relative",
      width: "100%",
      height: "100%",
      minHeight: "var(--arc-terminal-min-height, 10rem)",
      backgroundColor: "var(--sunken)",
      color: "var(--foreground)",
      overflow: "hidden",
      borderRadius: "var(--radius-md)",
      border: "1px solid var(--border)",
    }),
    flushRoot: arc({
      border: "none",
      borderRadius: "0",
    }),
    host: arc(layout.column, layout.growAuto, layout.minZeroBlock, {
      position: "relative",
      width: "100%",
      height: "100%",
      outline: "none",
      "&.wterm": {
        width: "100%",
        height: "100%",
        padding: "0.45rem 0.65rem",
        borderRadius: "0",
        boxShadow: "none",
        scrollbarGutter: "stable",
        scrollbarWidth: "thin",
        overscrollBehavior: "contain",
      },
    }),
    loading: arc(layout.column, {
      position: "absolute",
      inset: "0",
      padding: "0.75rem 1rem",
      gap: "0.5rem",
      backgroundColor: "var(--sunken)",
      zIndex: 1,
    }),
    loadingBar: arc({
      height: "0.7rem",
      borderRadius: "var(--radius-sm)",
      backgroundColor: "color-mix(in oklab, var(--muted-foreground) 16%, transparent)",
    }),
    error: arc(layout.column, {
      padding: "0.75rem 1rem",
      gap: "0.35rem",
      color: "var(--danger-foreground)",
      fontFamily: "var(--font-mono)",
      fontSize: "0.8125rem",
    }),
  },
});

type Slots = ReturnType<typeof terminalStyles>;

export interface TerminalProps extends Customisable<Slots> {
  /** Backend driving this terminal (virtual shell, WebSocket PTY, or `unkernel` Linux VM). */
  backend?: TerminalBackend;
  /** Optional URL to `wterm`'s libghostty-vt Wasm binary. */
  wasmUrl?: string;
  /** Renderer mode (`"dom"` for crisp native text or `"webgl"` for GPU-accelerated output). @default "dom" */
  renderer?: "dom" | "webgl";
  /** Font size in pixels. @default 13 */
  fontSize?: number;
  /** CSS monospace font stack. */
  fontFamily?: string;
  /** Cursor blink. @default true */
  cursorBlink?: boolean;
  /** Scrollback line limit. @default 5000 */
  scrollback?: number;
  /** Custom ANSI/chrome theme override; defaults to reactive Arc theme tokens. */
  theme?: TerminalTheme;
  /** Focus the terminal once initialized. @default false */
  autoFocus?: boolean;
  /** Omit outer border/radius (e.g. inside a workbench pane). @default false */
  flush?: boolean;
  minHeight?: string | number;
  /** Accessible region label. @default "Terminal" */
  label?: string;
  /** Fired once `wterm` is initialized and mounted. */
  onReady?: (controller: TerminalController) => void;
  /** Raw input listener (fires in addition to any attached `backend`). */
  onData?: (data: string) => void;
  /** Resize listener. */
  onResize?: (dims: TerminalDimensions) => void;
  /** OSC window title change listener. */
  onTitleChange?: (title: string) => void;
  /** Initialization or backend error listener. */
  onError?: (error: Error) => void;
}

const DEFAULT_FONT_FAMILY =
  'var(--font-mono, ui-monospace, "JetBrains Mono", "Fira Code", Menlo, Monaco, Consolas, "Liberation Mono", monospace)';

const IS_APPLE =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

function toDimension(value: string | number | undefined): string | undefined {
  if (value === undefined) return undefined;
  return typeof value === "number" ? `${value}px` : value;
}

/**
 * Sets wterm's font size and deterministic row height together (mirrors
 * `unkernel.dev`'s `setTermFont` so scaled/transitioning containers never
 * mis-measure `--term-row-height`).
 */
function setTermFont(el: HTMLElement, px: number, family: string): void {
  el.style.setProperty("--term-font-family", family);
  el.style.setProperty("--term-font-size", `${px}px`);
  el.style.setProperty("--term-row-height", `${Math.round(px * 1.25)}px`);
}

function createTerminalIO(
  term: WTerm,
  onDataListeners: Set<(data: string) => void>,
  onBinaryListeners: Set<(data: Uint8Array) => void>,
  onResizeListeners: Set<(dims: TerminalDimensions) => void>,
): TerminalIO {
  return {
    write(data: string | Uint8Array) {
      term.write(data);
    },
    writeln(line = "") {
      term.write(`${line}\r\n`);
    },
    clear() {
      term.write("\x1b[2J\x1b[3J\x1b[H");
    },
    onData(listener) {
      onDataListeners.add(listener);
      return () => {
        onDataListeners.delete(listener);
      };
    },
    onBinary(listener) {
      onBinaryListeners.add(listener);
      return () => {
        onBinaryListeners.delete(listener);
      };
    },
    onResize(listener) {
      onResizeListeners.add(listener);
      return () => {
        onResizeListeners.delete(listener);
      };
    },
    getDimensions() {
      return { cols: term.cols, rows: term.rows };
    },
  };
}

function createTerminalController(term: WTerm): TerminalController {
  return {
    write(data) {
      term.write(data);
    },
    writeln(line = "") {
      term.write(`${line}\r\n`);
    },
    clear() {
      term.write("\x1b[2J\x1b[3J\x1b[H");
    },
    reset() {
      term.write("\x1bc");
    },
    focus() {
      term.focus();
    },
    fit() {
      term.fit();
    },
    resize(cols, rows) {
      term.resize(cols, rows);
    },
    getDimensions() {
      return { cols: term.cols, rows: term.rows };
    },
    getSelection() {
      return term.getSelectionText() ?? "";
    },
    async copySelection() {
      const text = term.getSelectionText();
      if (!text || typeof navigator === "undefined" || !navigator.clipboard) return false;
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        return false;
      }
    },
  };
}

interface MountedTerminal {
  el: HTMLElement;
  term: WTerm;
  io: TerminalIO;
}

/**
 * Full VT100/xterm terminal emulator powered by `@wterm/dom` (`libghostty-vt`
 * compiled to Zig/Wasm with a crisp native DOM renderer — the exact engine used
 * by `unkernel.dev`), styled reactively with Arc theme tokens.
 */
export function Terminal(props: TerminalProps) {
  const [ready, setReady] = createSignal(false, { ownedWrite: true });
  const [error, setError] = createSignal<string | null>(null, { ownedWrite: true });
  const [mountedTerm, setMountedTerm] = createSignal<MountedTerminal | null>(null, {
    ownedWrite: true,
  });

  let hostEl: HTMLDivElement | undefined;
  let teardownTerminal: (() => void) | undefined;

  const dataListeners = new Set<(data: string) => void>();
  const binaryListeners = new Set<(data: Uint8Array) => void>();
  const resizeListeners = new Set<(dims: TerminalDimensions) => void>();

  onSettled(() => {
    if (isServer) return;
    const el = hostEl;
    if (!el || typeof window === "undefined") return;

    let runDisposed = false;
    let stopTheme: (() => void) | undefined;
    let resizeFrame: number | undefined;
    let containerObserver: ResizeObserver | undefined;
    let visibilityObserver: IntersectionObserver | undefined;
    const domAbort = new AbortController();

    const initialTheme = untrack(() => props.theme ?? readArcTerminalTheme());
    const fontSize = untrack(() => props.fontSize ?? 13);
    const fontFamily = untrack(() => props.fontFamily ?? DEFAULT_FONT_FAMILY);
    const cursorBlink = untrack(() => props.cursorBlink ?? true);
    const scrollback = untrack(() => props.scrollback ?? 5000);
    const renderer = untrack(() => props.renderer ?? "dom");
    const wasmUrl = untrack(() => props.wasmUrl);
    const autoFocus = untrack(() => props.autoFocus ?? false);

    // Guarantee a clean host container so remounts/HMR never leave stale grids.
    el.replaceChildren();
    setTermFont(el, fontSize, fontFamily);
    applyWtermTheme(el, initialTheme);

    const term = new WTerm(el, {
      wasmUrl,
      renderer,
      scrollbackLines: scrollback,
      cursorBlink,
      autoResize: true,
      onData: (data) => {
        for (const fn of dataListeners) fn(data);
        props.onData?.(data);
      },
      onBinary: (data) => {
        for (const fn of binaryListeners) fn(data);
      },
      onResize: (cols, rows) => {
        const dims = { cols, rows };
        for (const fn of resizeListeners) fn(dims);
        props.onResize?.(dims);
      },
      onTitle: (title) => {
        props.onTitleChange?.(title);
      },
    });

    // macOS Ctrl-C interrupt fix (same as `unkernel.dev`'s `ctrlCInterrupts`):
    // drop any selection so Ctrl-C always sends ^C instead of being ignored.
    el.addEventListener(
      "keydown",
      (ev) => {
        if (!term) return;
        if (
          IS_APPLE &&
          ev.ctrlKey &&
          !ev.shiftKey &&
          !ev.altKey &&
          !ev.metaKey &&
          !ev.isComposing &&
          ev.key.toLowerCase() === "c"
        ) {
          term.clearSelection();
          const sel = window.getSelection();
          if (sel?.toString()) sel.removeAllRanges();
          return;
        }
        if (ev.metaKey && !ev.ctrlKey && !ev.altKey && ev.key.toLowerCase() === "k") {
          ev.preventDefault();
          term.write("\x1b[2J\x1b[3J\x1b[H");
        }
      },
      { capture: true, signal: domAbort.signal },
    );

    function syncVisibility(intersecting: boolean): void {
      if (runDisposed) return;
      const visible = intersecting && document.visibilityState !== "hidden";
      term.setRenderingPaused(!visible);
    }

    let isIntersecting = true;
    if (typeof IntersectionObserver !== "undefined") {
      visibilityObserver = new IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        isIntersecting = entry.isIntersecting;
        syncVisibility(isIntersecting);
        if (isIntersecting && term && el.clientWidth > 0 && el.clientHeight > 0) {
          term.fit();
        }
      });
      visibilityObserver.observe(el);
    }

    document.addEventListener("visibilitychange", () => syncVisibility(isIntersecting), {
      signal: domAbort.signal,
    });

    void term
      .init()
      .then(() => {
        if (runDisposed || !el.isConnected || !term) return;

        // Re-apply font metrics after init() so transforms/transitions never skew row height.
        setTermFont(
          el,
          untrack(() => props.fontSize ?? 13),
          untrack(() => props.fontFamily ?? DEFAULT_FONT_FAMILY),
        );
        el.querySelector("textarea")?.setAttribute("enterkeyhint", "enter");
        term.fit();

        if (typeof ResizeObserver !== "undefined") {
          containerObserver = new ResizeObserver(() => {
            if (resizeFrame !== undefined) cancelAnimationFrame(resizeFrame);
            resizeFrame = requestAnimationFrame(() => {
              resizeFrame = undefined;
              if (!runDisposed && term && el.clientWidth > 0 && el.clientHeight > 0) {
                term.fit();
              }
            });
          });
          containerObserver.observe(el);
        }

        stopTheme = observeArcTerminalTheme((nextTheme) => {
          if (!runDisposed && !untrack(() => props.theme)) {
            applyWtermTheme(el, nextTheme);
          }
        });

        const io = createTerminalIO(term, dataListeners, binaryListeners, resizeListeners);
        const controller = createTerminalController(term);
        setMountedTerm({ el, term, io });
        setReady(true);

        if (autoFocus) term.focus();
        props.onReady?.(controller);
      })
      .catch((err: unknown) => {
        if (runDisposed) return;
        const asError = err instanceof Error ? err : new Error(String(err));
        setError(asError.message);
        props.onError?.(asError);
      });

    teardownTerminal = () => {
      runDisposed = true;
      domAbort.abort();
      if (resizeFrame !== undefined) cancelAnimationFrame(resizeFrame);
      containerObserver?.disconnect();
      visibilityObserver?.disconnect();
      stopTheme?.();
      term.destroy();
      el.replaceChildren();
    };
  });

  // Synchronize reactive display props (theme, font size, font family).
  let appliedFontSize: number | undefined;
  let appliedFontFamily: string | undefined;
  let appliedTheme: TerminalTheme | undefined;

  createEffect(
    () => {
      const mounted = mountedTerm();
      if (!mounted) return null;
      return {
        mounted,
        theme: props.theme,
        fontSize: props.fontSize ?? 13,
        fontFamily: props.fontFamily ?? DEFAULT_FONT_FAMILY,
      };
    },
    (next) => {
      if (!next) return;
      const { mounted, theme, fontSize, fontFamily } = next;
      if (theme !== undefined && theme !== appliedTheme) {
        appliedTheme = theme;
        applyWtermTheme(mounted.el, theme);
      }
      if (
        (appliedFontSize !== undefined && fontSize !== appliedFontSize) ||
        (appliedFontFamily !== undefined && fontFamily !== appliedFontFamily)
      ) {
        setTermFont(mounted.el, fontSize, fontFamily);
        mounted.term.fit();
      }
      appliedFontSize = fontSize;
      appliedFontFamily = fontFamily;
    },
  );

  // Attach backend ONCE per unique `(mounted, backend)` pair so unrelated parent
  // re-evaluations never dispose and restart a running shell or Linux VM.
  let attachedTerm: MountedTerminal | null = null;
  let attachedBackend: TerminalBackend | undefined;
  let detachBackend: (() => void) | undefined;

  createEffect(
    () => {
      const mounted = mountedTerm();
      const backend = props.backend;
      return mounted && backend ? ([mounted, backend] as const) : null;
    },
    (pair) => {
      const mounted = pair?.[0] ?? null;
      const backend = pair?.[1];
      if (mounted === attachedTerm && backend === attachedBackend) return;

      detachBackend?.();
      detachBackend = undefined;
      attachedTerm = mounted;
      attachedBackend = backend;

      if (!mounted || !backend) return;

      const unsubResize = mounted.io.onResize(({ cols, rows }) => {
        backend.resize?.(cols, rows);
      });

      let active = true;
      void Promise.resolve(backend.start(mounted.io)).catch((err: unknown) => {
        if (!active) return;
        const asError = err instanceof Error ? err : new Error(String(err));
        mounted.io.writeln(`\x1b[31m[${backend.name}] ${asError.message}\x1b[0m`);
        props.onError?.(asError);
      });

      detachBackend = () => {
        active = false;
        unsubResize();
        backend.dispose?.();
      };
    },
  );

  // Clean up the terminal and any active backend when `<Terminal />` unmounts.
  onCleanup(() => {
    detachBackend?.();
    detachBackend = undefined;
    attachedTerm = null;
    attachedBackend = undefined;
    teardownTerminal?.();
    teardownTerminal = undefined;
  });

  function cls(): Slots {
    return parts(terminalStyles(), props.classes);
  }
  function rootStyle(): Record<string, string> | undefined {
    const h = toDimension(props.minHeight);
    return h !== undefined ? { "--arc-terminal-min-height": h } : undefined;
  }

  return (
    <div
      role="region"
      aria-label={props.label ?? "Terminal"}
      data-slot="terminal"
      class={arc(
        cls().root,
        props.flush === true ? cls().flushRoot : undefined,
        props.class,
        props.className,
      )}
      style={rootStyle()}
      onClick={() => mountedTerm()?.term.focus()}
    >
      <Show when={!ready() && error() === null}>
        <div class={cls().loading} aria-busy="true" aria-label="Loading terminal">
          <div class={cls().loadingBar} style={{ width: "42%" }} />
          <div class={cls().loadingBar} style={{ width: "68%" }} />
          <div class={cls().loadingBar} style={{ width: "31%" }} />
        </div>
      </Show>
      <Show when={error() !== null}>
        <div class={cls().error} role="alert">
          <span>Terminal failed to initialize: {error()}</span>
        </div>
      </Show>
      <div
        ref={(el: HTMLDivElement) => {
          hostEl = el;
        }}
        data-slot="terminal-host"
        class={cls().host}
      />
    </div>
  );
}

import { variants } from "@barqjs/css";
import { createEffect, createSignal, onCleanup, onSettled, untrack } from "@barqjs/core";
import { isServer } from "@barqjs/web";
import type * as monaco from "monaco-editor";

import { type Customisable, parts } from "@barqjs/arc";
import {
  arcLayer as arc,
  codeFlush,
  codeFrame,
  codeSurface,
  codeVars,
  layout,
} from "@barqjs/arc/style";
import { loadMonaco } from "./load-monaco.ts";
import { type MonacoThemeName, applyMonacoTheme, syncMonacoTheme } from "./theme.ts";
import { ensureMonacoWorkers } from "./workers.ts";

export const monacoDiffStyles = variants({
  slots: {
    root: arc({}),
    host: arc(layout.column, layout.growAuto, layout.minZeroBlock, {
      width: "100%",
      height: "100%",
      minHeight: "var(--code-min-height, 14rem)",
    }),
  },
});

type Slots = ReturnType<typeof monacoDiffStyles>;

export interface MonacoDiffProps extends Customisable<Slots> {
  original: string;
  modified: string;
  language?: string;
  /**
   * Editor color theme. Defaults to `"arc"` (live-synced to Arc's CSS tokens).
   * Accepts any built-in preset or custom theme registered via `registerMonacoTheme`.
   */
  theme?: MonacoThemeName;
  /** @default true */
  sideBySide?: boolean;
  readOnly?: boolean;
  flush?: boolean;
  minHeight?: string | number;
  maxHeight?: string | number;
  label?: string;
}

/** A Monaco side-by-side or inline diff viewer synced to Arc's theme. */
export function MonacoDiff(props: MonacoDiffProps) {
  function cls(): Slots {
    return parts(monacoDiffStyles(), props.classes);
  }
  const [mounted, setMounted] = createSignal(false, { ownedWrite: true });
  let container: HTMLDivElement | undefined;
  let monacoApi: typeof monaco | undefined;
  let diffEditor: monaco.editor.IStandaloneDiffEditor | undefined;
  let origModel: monaco.editor.ITextModel | undefined;
  let modModel: monaco.editor.ITextModel | undefined;
  let releaseTheme: (() => void) | undefined;
  let disposed = false;

  createEffect(
    () => [mounted(), props.theme] as const,
    ([isMounted, theme]) => {
      releaseTheme?.();
      releaseTheme = undefined;
      if (isMounted && monacoApi) {
        releaseTheme = syncMonacoTheme(monacoApi, theme);
      }
    },
  );

  createEffect(
    () => [props.original, props.modified] as const,
    ([orig, mod]) => {
      if (origModel && origModel.getValue() !== orig) origModel.setValue(orig);
      if (modModel && modModel.getValue() !== mod) modModel.setValue(mod);
    },
  );

  createEffect(
    () => props.language ?? "plaintext",
    (lang) => {
      if (!monacoApi) return;
      if (origModel && origModel.getLanguageId() !== lang) {
        monacoApi.editor.setModelLanguage(origModel, lang);
      }
      if (modModel && modModel.getLanguageId() !== lang) {
        monacoApi.editor.setModelLanguage(modModel, lang);
      }
    },
  );

  createEffect(
    () => [props.sideBySide ?? true, props.readOnly ?? true] as const,
    ([sideBySide, readOnly]) => {
      diffEditor?.updateOptions({ renderSideBySide: sideBySide, readOnly });
    },
  );

  onSettled(() => {
    if (isServer) return;
    const host = container;
    if (!host) return;
    void loadMonaco().then((m) => {
      if (disposed || container !== host) return;
      monacoApi = m;
      ensureMonacoWorkers();
      const resolvedTheme = applyMonacoTheme(
        m,
        untrack(() => props.theme),
      );
      const lang = untrack(() => props.language ?? "plaintext");
      origModel = m.editor.createModel(
        untrack(() => props.original),
        lang,
      );
      modModel = m.editor.createModel(
        untrack(() => props.modified),
        lang,
      );
      diffEditor = m.editor.createDiffEditor(host, {
        theme: resolvedTheme,
        automaticLayout: true,
        renderSideBySide: untrack(() => props.sideBySide ?? true),
        readOnly: untrack(() => props.readOnly ?? true),
        fontSize: 13,
        lineHeight: 20,
        fontFamily: "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)",
        scrollBeyondLastLine: false,
        minimap: { enabled: false },
        bracketPairColorization: { enabled: true },
        guides: {
          bracketPairs: "active",
          bracketPairsHorizontal: false,
          indentation: true,
        },
        ariaLabel: untrack(() => props.label),
      });
      diffEditor.setModel({ original: origModel, modified: modModel });
      setMounted(true);
    });
  });

  onCleanup(() => {
    disposed = true;
    releaseTheme?.();
    releaseTheme = undefined;
    diffEditor?.dispose();
    origModel?.dispose();
    modModel?.dispose();
    diffEditor = undefined;
    origModel = undefined;
    modModel = undefined;
    monacoApi = undefined;
  });

  return (
    <div
      class={arc(
        codeSurface,
        props.flush === true ? codeFlush : codeFrame,
        cls().root,
        props.class,
        props.className,
      )}
      data-slot="monaco-diff"
      dir="ltr"
      style={codeVars({
        minHeight: props.minHeight,
        maxHeight: props.maxHeight,
      })}
    >
      <div
        ref={(node: HTMLDivElement) => {
          container = node;
        }}
        class={cls().host}
        data-slot="monaco-diff-host"
      />
    </div>
  );
}

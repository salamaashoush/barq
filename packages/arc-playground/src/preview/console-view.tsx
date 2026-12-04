import { ConsoleLogView, type ConsoleLogViewProps, bracketsBalanced } from "@barqjs/arc-workbench";

import type { PreviewConsole } from "./console.ts";

export interface PreviewConsoleViewProps extends Omit<
  ConsoleLogViewProps,
  "entries" | "contexts" | "preserveLog" | "onPreserveLogChange" | "onClear" | "onEvaluate" | "live"
> {
  console: PreviewConsole;
}

/**
 * A preview's console in a `ConsoleLogView`: its pages' and workers' lines
 * and the build's problems, a context picker, preserve log, clear, and a
 * prompt that runs in the page or the worker shown.
 *
 * ```tsx
 * const log = previewConsole({ server, origin });
 * <PreviewFrame server={server} origin={origin} console={log} onOpenLocation={reveal} />
 * <PreviewConsoleView console={log} onOpenLocation={reveal} height="100%" flush />
 * ```
 */
export function PreviewConsoleView(props: PreviewConsoleViewProps) {
  return (
    <ConsoleLogView
      {...props}
      entries={props.console.entries()}
      contexts={props.console.contexts()}
      live
      preserveLog={props.console.preserveLog()}
      onPreserveLogChange={(on) => props.console.setPreserveLog(on)}
      onClear={() => props.console.clear()}
      onEvaluate={(expression, context) => void props.console.evaluate(expression, context)}
      isComplete={props.isComplete ?? bracketsBalanced}
    />
  );
}

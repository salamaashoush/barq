import type { SourceLocation } from "@barqjs/arc";

import type { ResultItem } from "./result-tree.tsx";

/** A rule the tool checks, named by the results' `ruleId`. */
export interface SarifRule {
  id: string;
  name?: string;
  description?: string;
  helpUri?: string;
}

/** The analysis that produced the results, as SARIF names it. */
export interface SarifTool {
  name: string;
  version?: string;
  informationUri?: string;
  rules?: readonly SarifRule[];
}

type SarifLevel = "error" | "warning" | "note" | "none";

const LEVELS: Readonly<Record<string, SarifLevel>> = {
  error: "error",
  failed: "error",
  falsified: "error",
  warning: "warning",
  timeout: "warning",
  unknown: "warning",
  info: "note",
  hint: "note",
};

function place(location: SourceLocation): Record<string, unknown> {
  return {
    physicalLocation: {
      artifactLocation: { uri: location.uri },
      region: {
        startLine: location.line,
        ...(location.column === undefined ? {} : { startColumn: location.column }),
        ...(location.endLine === undefined ? {} : { endLine: location.endLine }),
        ...(location.endColumn === undefined ? {} : { endColumn: location.endColumn }),
      },
    },
  };
}

/**
 * Result rows as a SARIF 2.1.0 log, for a code scanner or an editor to read:
 * each row with a status of its own (not a group's) is a result, its code
 * the rule, its place and related places its locations, and a muted row a
 * suppressed result. `levels` maps a caller's own statuses.
 */
export function sarifLog(
  tool: SarifTool,
  items: readonly ResultItem[],
  levels: Readonly<Record<string, SarifLevel>> = {},
): Record<string, unknown> {
  const results: Record<string, unknown>[] = [];
  function walk(list: readonly ResultItem[]): void {
    for (const item of list) {
      const children = item.children ?? [];
      const below = children.some(function bears(child: ResultItem): boolean {
        return child.status !== undefined || (child.children ?? []).some(bears);
      });
      if (item.status !== undefined && !below) {
        results.push({
          ...(item.code === undefined ? {} : { ruleId: item.code.value }),
          level: levels[item.status] ?? LEVELS[item.status] ?? "none",
          message: { text: item.label },
          ...(item.location === undefined ? {} : { locations: [place(item.location)] }),
          ...((item.related?.length ?? 0) === 0
            ? {}
            : {
                relatedLocations: (item.related ?? []).map((one, id) => ({
                  id,
                  ...place(one.location),
                  message: { text: one.message },
                })),
              }),
          ...(item.muted === true ? { suppressions: [{ kind: "external" }] } : {}),
        });
      }
      walk(children);
    }
  }
  walk(items);
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: tool.name,
            ...(tool.version === undefined ? {} : { version: tool.version }),
            ...(tool.informationUri === undefined ? {} : { informationUri: tool.informationUri }),
            ...(tool.rules === undefined
              ? {}
              : {
                  rules: tool.rules.map((rule) => ({
                    id: rule.id,
                    ...(rule.name === undefined ? {} : { name: rule.name }),
                    ...(rule.description === undefined
                      ? {}
                      : { shortDescription: { text: rule.description } }),
                    ...(rule.helpUri === undefined ? {} : { helpUri: rule.helpUri }),
                  })),
                }),
          },
        },
        results,
      },
    ],
  };
}

import { For, Show } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { tokens } from "@barqjs/ui/theme/tokens";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import { edge, fg, gap, layout, place, surface, type } from "../style/index.ts";
import type { Tone } from "../theme/tokens.ts";
import { CopyButton } from "./copy-button.tsx";
import { Status } from "./status.tsx";

export interface DnsRecordStatus {
  label: string;
  tone: Tone;
}

export interface DnsRecord {
  id?: string;
  type: string;
  name: string;
  value: string;
  ttl?: string;
  status?: DnsRecordStatus;
}

export interface DnsRecordLabels {
  type?: string;
  name?: string;
  value?: string;
  ttl?: string;
  status?: string;
  copyName?: (record: DnsRecord) => string;
  copyValue?: (record: DnsRecord) => string;
}

export const dnsRecordsStyles = variants({
  slots: {
    root: arc(surface.card, layout.scrollInline),
    table: arc(layout.fill, type.sm, { borderCollapse: "collapse" }),
    head: arc(surface.sunken, edge.bottom, fg.muted),
    th: arc(type.xs, type.medium, place.padded, type.tableHead),
    row: arc({ "& + &": { borderBlockStart: `1px solid ${tokens.border}` } }),
    typeCell: arc(type.mono, type.strong, type.xs, place.padded, type.tableHead),
    cell: arc(place.padded),
    copyRow: arc(layout.row, gap[1.5], layout.minZero),
    monoValue: arc(type.mono, type.xs, layout.minZero, { whiteSpace: "nowrap" }),
    ttl: arc(type.mono, type.xs, fg.muted, { whiteSpace: "nowrap" }),
  },
});

export type DnsRecordsSlots = ReturnType<typeof dnsRecordsStyles>;

export interface DnsRecordsProps extends Customisable<DnsRecordsSlots> {
  records: readonly DnsRecord[];
  labels?: DnsRecordLabels;
  /** Accessible table caption/label. @default "DNS records" */
  caption?: string;
  id?: string;
}

/**
 * Copyable DNS verification table (TXT, CNAME, MX, A, etc.) with LTR monospace
 * cells, one-click clipboard copy on both host name and value, and optional TTL
 * and verification status badges.
 */
export function DnsRecords(props: DnsRecordsProps) {
  function cls(): DnsRecordsSlots {
    return parts(dnsRecordsStyles(), props.classes);
  }

  function hasTtl(): boolean {
    return props.records.some((r) => r.ttl !== undefined);
  }

  function hasStatus(): boolean {
    return props.records.some((r) => r.status !== undefined);
  }

  return (
    <div
      id={props.id}
      class={arc(cls().root, props.class, props.className)}
      data-slot="dns-records"
    >
      <table class={cls().table} aria-label={props.caption ?? "DNS records"}>
        <thead class={cls().head}>
          <tr>
            <th scope="col" class={cls().th}>
              {props.labels?.type ?? "Type"}
            </th>
            <th scope="col" class={cls().th}>
              {props.labels?.name ?? "Name"}
            </th>
            <th scope="col" class={cls().th}>
              {props.labels?.value ?? "Value"}
            </th>
            <Show when={hasTtl()}>
              <th scope="col" class={cls().th}>
                {props.labels?.ttl ?? "TTL"}
              </th>
            </Show>
            <Show when={hasStatus()}>
              <th scope="col" class={cls().th}>
                {props.labels?.status ?? "Status"}
              </th>
            </Show>
          </tr>
        </thead>
        <tbody>
          <For each={props.records}>
            {(record) => (
              <tr class={cls().row} data-slot="dns-record">
                <th scope="row" class={cls().typeCell} dir="ltr">
                  {record.type}
                </th>
                <td class={cls().cell}>
                  <span class={cls().copyRow}>
                    <span class={cls().monoValue} dir="ltr">
                      {record.name}
                    </span>
                    <CopyButton
                      value={record.name}
                      label={
                        props.labels?.copyName?.(record) ?? `Copy name for ${record.type} record`
                      }
                    />
                  </span>
                </td>
                <td class={cls().cell}>
                  <span class={cls().copyRow}>
                    <span class={cls().monoValue} dir="ltr">
                      {record.value}
                    </span>
                    <CopyButton
                      value={record.value}
                      label={
                        props.labels?.copyValue?.(record) ?? `Copy value for ${record.type} record`
                      }
                    />
                  </span>
                </td>
                <Show when={hasTtl()}>
                  <td class={cls().cell}>
                    <span class={cls().ttl} dir="ltr">
                      {record.ttl ?? "Auto"}
                    </span>
                  </td>
                </Show>
                <Show when={hasStatus()}>
                  <td class={cls().cell}>
                    <Show when={record.status !== undefined}>
                      <Status tone={record.status?.tone ?? "neutral"}>
                        {record.status?.label ?? ""}
                      </Status>
                    </Show>
                  </td>
                </Show>
              </tr>
            )}
          </For>
        </tbody>
      </table>
    </div>
  );
}

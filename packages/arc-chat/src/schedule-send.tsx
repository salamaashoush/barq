import { type Child, For, Show, children, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Clock } from "@barqjs/lucide/icons/clock";
import { Button } from "@barqjs/ui/button";
import { Field, FieldLabel } from "@barqjs/ui/field";
import { Input } from "@barqjs/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@barqjs/ui/popover";

import { type Customisable, parts } from "@barqjs/arc";
import {
  arcLayer as arc,
  bg,
  edge,
  fg,
  focus,
  gap,
  interaction,
  layout,
  plainList,
  rounded,
  space,
  type,
} from "@barqjs/arc/style";

export interface SchedulePreset {
  id: string;
  label: string;
  detail: string;
  resolve: (now: Date) => Date;
}

export function defaultSchedulePresets(): readonly SchedulePreset[] {
  return [
    {
      id: "30m",
      label: "In 30 minutes",
      detail: "+30 min",
      resolve: (now) => new Date(now.getTime() + 30 * 60_000),
    },
    {
      id: "tomorrow-9am",
      label: "Tomorrow morning",
      detail: "9:00 AM",
      resolve: (now) => {
        const d = new Date(now);
        d.setDate(d.getDate() + 1);
        d.setHours(9, 0, 0, 0);
        return d;
      },
    },
    {
      id: "next-monday",
      label: "Next Monday",
      detail: "9:00 AM",
      resolve: (now) => {
        const d = new Date(now);
        const daysUntilMon = (1 - d.getDay() + 7) % 7 || 7;
        d.setDate(d.getDate() + daysUntilMon);
        d.setHours(9, 0, 0, 0);
        return d;
      },
    },
  ];
}

export const scheduleSendStyles = variants({
  slots: {
    content: arc(layout.column, gap[3], { width: "18rem", padding: space.x3 }),
    heading: arc(type.label),
    presetList: arc(plainList, layout.column, gap[1]),
    presetButton: arc(
      layout.row,
      layout.between,
      gap[2],
      bg.transparent,
      edge.none,
      rounded.md,
      focus.visible,
      interaction.pressable,
      fg.default,
      type.sm,
      {
        width: "100%",
        paddingInline: space.x2_5,
        paddingBlock: space.x1_5,
        textAlign: "start",
        ":hover": { backgroundColor: "var(--muted)" },
      },
    ),
    presetDetail: arc(type.meta, type.numeric),
    customSection: arc(layout.column, gap[2], edge.top, { paddingBlockStart: space.x3 }),
    inputs: arc(gap[2], { display: "grid", gridTemplateColumns: "1fr 1fr" }),
  },
});

export type ScheduleSendSlots = ReturnType<typeof scheduleSendStyles>;

export interface ScheduleSendPopoverProps extends Customisable<ScheduleSendSlots> {
  onSchedule: (isoDateTime: string) => void;
  presets?: readonly SchedulePreset[];
  disabled?: boolean;
  trigger?: Child;
  label?: string;
}

/**
 * Popover for scheduling a chat message or announcement at a quick preset
 * ("In 30 minutes", "Tomorrow morning", "Next Monday") or a custom date/time.
 */
export function ScheduleSendPopover(props: ScheduleSendPopoverProps) {
  const [open, setOpen] = createSignal(false, { ownedWrite: true });
  const [date, setDate] = createSignal("", { ownedWrite: true });
  const [time, setTime] = createSignal("09:00", { ownedWrite: true });

  function cls(): ScheduleSendSlots {
    return parts(scheduleSendStyles(), props.classes);
  }

  const trigger = children(() => props.trigger);

  function presets(): readonly SchedulePreset[] {
    return props.presets ?? defaultSchedulePresets();
  }

  function customDateValid(): Date | null {
    if (!date()) return null;
    const candidate = new Date(`${date()}T${time() || "09:00"}:00`);
    if (Number.isNaN(candidate.getTime())) return null;
    return candidate.getTime() > Date.now() ? candidate : null;
  }

  function pickPreset(preset: SchedulePreset): void {
    const dt = preset.resolve(new Date());
    props.onSchedule(dt.toISOString());
    setOpen(false);
  }

  function submitCustom(): void {
    const dt = customDateValid();
    if (!dt) return;
    props.onSchedule(dt.toISOString());
    setDate("");
    setTime("09:00");
    setOpen(false);
  }

  return (
    <Popover isOpen={open()} onOpenChange={setOpen}>
      <PopoverTrigger>
        <Show
          when={!trigger.isEmpty()}
          fallback={
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={props.disabled === true}
              aria-label={props.label ?? "Schedule message"}
            >
              <Clock aria-hidden="true" />
              Schedule
            </Button>
          }
        >
          {props.trigger}
        </Show>
      </PopoverTrigger>
      <PopoverContent
        class={arc(cls().content, props.class, props.className)}
        data-slot="schedule-send-popover"
      >
        <span class={cls().heading}>{props.label ?? "Schedule send"}</span>
        <ul class={cls().presetList}>
          <For each={presets()}>
            {(preset) => (
              <li>
                <button type="button" class={cls().presetButton} onClick={() => pickPreset(preset)}>
                  <span>{preset.label}</span>
                  <span class={cls().presetDetail}>{preset.detail}</span>
                </button>
              </li>
            )}
          </For>
        </ul>
        <div class={cls().customSection}>
          <div class={cls().inputs}>
            <Field>
              <FieldLabel>Date</FieldLabel>
              <Input
                type="date"
                value={date()}
                onInput={(e: Event) => setDate((e.currentTarget as HTMLInputElement).value)}
              />
            </Field>
            <Field>
              <FieldLabel>Time</FieldLabel>
              <Input
                type="time"
                value={time()}
                onInput={(e: Event) => setTime((e.currentTarget as HTMLInputElement).value)}
              />
            </Field>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={customDateValid() === null}
            onPress={submitCustom}
          >
            Schedule for custom time
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

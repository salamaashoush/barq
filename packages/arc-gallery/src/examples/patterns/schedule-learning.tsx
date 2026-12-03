import { createSignal } from "@barqjs/core";
import {
  CourseContents,
  Inline,
  MonthCalendarGrid,
  Rubric,
  Stack,
  Text,
  WeekScheduleGrid,
} from "@barqjs/arc";
import { PinnedMessagesPanel, ScheduleSendPopover } from "@barqjs/arc-chat";
import { AssertionList } from "@barqjs/arc-workbench";

export default function ScheduleLearningDemo() {
  const [year, setYear] = createSignal(2026, { ownedWrite: true });
  const [month, setMonth] = createSignal(11, { ownedWrite: true });
  const [grades, setGrades] = createSignal<Record<string, string | undefined>>(
    { clarity: "exemplary", depth: "proficient" },
    { ownedWrite: true },
  );
  const [scheduled, setScheduled] = createSignal<string | undefined>(undefined, {
    ownedWrite: true,
  });

  return (
    <Stack gap={6}>
      <MonthCalendarGrid
        year={year()}
        month={month()}
        today="2026-12-01"
        days={{ "2026-12-25": { note: "Holiday", closed: true } }}
        events={[
          {
            id: "e1",
            date: "2026-12-01",
            title: "Arc v1.0 release",
            time: "10:00",
            tone: "success",
          },
          { id: "e2", date: "2026-12-04", title: "On-call handoff", time: "09:00", tone: "info" },
          {
            id: "e3",
            date: "2026-12-10",
            title: "Maintenance window",
            time: "02:00",
            tone: "warning",
          },
        ]}
        onNavigate={(y, m) => {
          setYear(y);
          setMonth(m);
        }}
        onToday={() => {
          setYear(2026);
          setMonth(11);
        }}
      />

      <WeekScheduleGrid
        label="Weekly timetable & on-call matrix"
        columns={[
          { id: "mon", label: "Mon", sublabel: "Dec 1" },
          { id: "tue", label: "Tue", sublabel: "Dec 2" },
          { id: "wed", label: "Wed", sublabel: "Dec 3" },
        ]}
        slots={[
          { id: "p1", label: "Period 1", timeRange: "08:30–09:30" },
          { id: "p2", label: "Period 2", timeRange: "09:45–10:45" },
        ]}
        entries={[
          {
            id: "s1",
            columnId: "mon",
            slotId: "p1",
            title: "Mathematics",
            meta: "Room 204",
            tone: "info",
          },
          {
            id: "s2",
            columnId: "tue",
            slotId: "p1",
            title: "Physics Lab",
            meta: "Lab B",
            tone: "success",
          },
          {
            id: "s3",
            columnId: "wed",
            slotId: "p2",
            title: "Primary On-Call",
            meta: "Nadia",
            tone: "warning",
          },
        ]}
      />

      <Rubric
        criteria={[
          {
            id: "clarity",
            title: "Structure & clarity",
            levels: [
              {
                id: "developing",
                title: "Developing",
                points: 4,
                description: "Main idea present but loosely organized.",
              },
              {
                id: "proficient",
                title: "Proficient",
                points: 8,
                description: "Clear transitions and well-supported thesis.",
              },
              {
                id: "exemplary",
                title: "Exemplary",
                points: 10,
                description: "Compelling argument with crisp structure.",
              },
            ],
          },
          {
            id: "depth",
            title: "Technical evidence",
            levels: [
              {
                id: "developing",
                title: "Developing",
                points: 4,
                description: "Few concrete citations.",
              },
              {
                id: "proficient",
                title: "Proficient",
                points: 8,
                description: "Accurate benchmarks and examples.",
              },
              {
                id: "exemplary",
                title: "Exemplary",
                points: 10,
                description: "Comprehensive proofs and edge-case analysis.",
              },
            ],
          },
        ]}
        selected={grades()}
        onSelect={(cId, lId) => setGrades((prev) => ({ ...prev, [cId]: lId }))}
      />

      <CourseContents
        label="Compiler design course"
        groups={[
          {
            id: "u1",
            title: "Unit 1 · Lexical & Syntax Analysis",
            note: "1 of 2 completed",
            items: [
              {
                id: "l1",
                title: "Tokenizing UTF-8 source streams",
                state: "done",
                length: "12 min",
              },
              {
                id: "l2",
                title: "Pratt expression parsing",
                state: "open",
                current: true,
                length: "18 min",
                parts: [
                  { id: "p1", title: "Binding power intuition", time: "00:00", active: true },
                  {
                    id: "p2",
                    title: "Prefix & infix nud/led handlers",
                    time: "06:40",
                    inset: true,
                  },
                ],
              },
              { id: "l3", title: "Error recovery strategies", state: "locked", length: "15 min" },
            ],
          },
        ]}
      />

      <AssertionList
        assertions={[
          {
            id: "a1",
            source: "Status code",
            comparison: "equals",
            expected: "200",
            actual: "200",
            passed: true,
          },
          {
            id: "a2",
            source: "JSON body",
            property: "$.status",
            comparison: "equals",
            expected: "ok",
            actual: "ok",
            passed: true,
          },
          {
            id: "a3",
            source: "Response time",
            property: "p95",
            comparison: "less than",
            expected: "250 ms",
            actual: "390 ms",
            passed: false,
            delta: "140 ms over",
          },
        ]}
      />

      <Stack gap={3}>
        <Inline gap={3}>
          <ScheduleSendPopover onSchedule={setScheduled} />
          <Text size="sm" color="muted">
            {scheduled()
              ? `Scheduled for ${scheduled() ?? ""}`
              : "Pick a preset or custom send time"}
          </Text>
        </Inline>
        <PinnedMessagesPanel
          items={[
            {
              id: "p1",
              authorName: "Salama",
              sentAt: "2026-12-01T12:00:00Z",
              body: "All @barqjs/arc packages are now split into focused zero-bloat modules.",
              pinnedBy: "Nadia",
            },
          ]}
          onUnpin={() => {}}
        />
      </Stack>
    </Stack>
  );
}

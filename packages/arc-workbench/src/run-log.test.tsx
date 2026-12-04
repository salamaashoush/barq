import { describe, expect, test } from "bun:test";
import { createRoot, createSignal } from "@barqjs/core";
import { memoryKeyValueStore } from "@barqjs/primitives/storage";
import { ariaViolations, render, screen, user } from "@barqjs/testing";

import { settle } from "./test-arc.ts";
import { type RunEntry, RunLog, runLogStore } from "./run-log.tsx";

interface Call extends RunEntry {
  result?: string;
}

const ENTRIES: readonly Call[] = [
  {
    id: "1",
    time: 0,
    kind: "local",
    title: "(coin.details 'alice)",
    scope: "chain 0",
    status: "passed",
    cost: { label: "gas", value: "12" },
    result: "{balance: 1.0}",
  },
  {
    id: "2",
    time: 1000,
    kind: "send",
    title: "(coin.transfer 'alice 'bob 1.0)",
    scope: "chain 1",
    status: "failed",
    reference: { label: "Request key", value: "abcdef0123456789abcdef" },
  },
  {
    id: "3",
    time: 2000,
    kind: "deploy",
    title: "token: install",
    scope: "chain 0",
    status: "running",
  },
];

function titles(): string[] {
  return screen.getAllByRole("rowheader").map((cell) => cell.textContent ?? "");
}

describe("RunLog", () => {
  test("lists what ran newest first, opens one beside the list, and runs it again", async () => {
    const [selected, setSelected] = createSignal<string | undefined>(undefined);
    const rerun: string[] = [];
    render(() => (
      <RunLog
        entries={ENTRIES}
        selected={selected()}
        onSelect={setSelected}
        kinds={{ local: "Local", send: "Send", deploy: "Deploy" }}
        detail={(entry) => <p>{entry.result ?? "no result"}</p>}
        onRerun={(entry) => rerun.push(entry.id)}
        canRerun={(entry) => entry.kind !== "deploy"}
      />
    ));
    await settle();
    expect(titles()).toEqual([
      "token: install",
      "(coin.transfer 'alice 'bob 1.0)",
      "(coin.details 'alice)",
    ]);
    expect(screen.getByRole("status").textContent).toBe("3 runs");
    await user.click(screen.getByText("(coin.details 'alice)"));
    await settle();
    const detail = document.querySelector("[data-slot=run-log-detail]");
    expect(detail?.textContent).toContain("{balance: 1.0}");
    expect(detail?.textContent).toContain("12 gas");
    await user.click(screen.getByRole("button", { name: "Run again" }));
    expect(rerun).toEqual(["1"]);
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("status and kind chips and the search narrow it, and clearing the filters shows all", async () => {
    render(() => (
      <RunLog entries={ENTRIES} kinds={{ local: "Local", send: "Send", deploy: "Deploy" }} />
    ));
    await settle();
    await user.click(screen.getByRole("button", { name: /Failed/ }));
    await settle();
    expect(titles()).toEqual(["(coin.transfer 'alice 'bob 1.0)"]);
    expect(screen.getByRole("status").textContent).toBe("1 of 3 runs");
    await user.click(screen.getByRole("button", { name: /Failed/ }));
    await user.type(screen.getByRole("searchbox", { name: "Filter runs" }), "chain 0");
    await settle();
    expect(titles()).toEqual(["token: install", "(coin.details 'alice)"]);
    await user.type(screen.getByRole("searchbox", { name: "Filter runs" }), " nothing");
    await settle();
    expect(screen.getByText("No run matches the filter.")).toBeDefined();
  });

  test("an empty log says so, and Clear runs is offered only when there is something", async () => {
    let cleared = 0;
    render(() => (
      <RunLog
        entries={[]}
        empty="Calls and deploys are kept here."
        onClear={() => (cleared += 1)}
      />
    ));
    await settle();
    expect(screen.getByText("Nothing has run yet.")).toBeDefined();
    expect(screen.getByText("Calls and deploys are kept here.")).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Clear runs" }).getAttribute("aria-disabled") ??
        screen.getByRole<HTMLButtonElement>("button", { name: "Clear runs" }).disabled.toString(),
    ).toMatch(/true/);
    expect(cleared).toBe(0);
  });
});

describe("runLogStore", () => {
  test("keeps each project's log, follows a new key, and keeps the latest few", async () => {
    const store = memoryKeyValueStore();
    const [project, setProject] = createSignal("toy/a");
    let log!: ReturnType<typeof runLogStore<Call>>;
    const dispose = createRoot((done) => {
      log = runLogStore<Call>({ key: project, keep: 2, store });
      return done;
    });
    await settle();
    expect(log.loaded()).toBe(true);
    log.record({ ...ENTRIES[0]!, status: "running" });
    log.update("1", { status: "passed", result: "ok" });
    log.record(ENTRIES[1]!);
    log.record(ENTRIES[2]!);
    await settle();
    expect(log.entries().map((entry) => entry.id)).toEqual(["2", "3"]);
    setProject("toy/b");
    await settle();
    expect(log.entries()).toEqual([]);
    log.record(ENTRIES[0]!);
    setProject("toy/a");
    await settle();
    expect(log.entries().map((entry) => entry.id)).toEqual(["2", "3"]);
    expect(await store.get<Call[]>("toy/b")).toEqual([ENTRIES[0]!]);
    log.clear();
    expect(await store.get<Call[]>("toy/a")).toEqual([]);
    dispose();
  });

  test("what is recorded before the log has loaded joins what was kept", async () => {
    const store = memoryKeyValueStore();
    await store.set("toy", [ENTRIES[0]]);
    const log = runLogStore<Call>({ key: "toy", store });
    log.record(ENTRIES[1]!);
    await settle();
    expect(log.entries().map((entry) => entry.id)).toEqual(["1", "2"]);
    expect((await store.get<Call[]>("toy"))?.map((entry) => entry.id)).toEqual(["1", "2"]);
  });
});

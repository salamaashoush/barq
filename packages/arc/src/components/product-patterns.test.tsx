import { describe, expect, test } from "bun:test";
import { createSignal, flush, type ParentProps } from "@barqjs/core";
import { provideLocale } from "@barqjs/aria/i18n";
import { fireEvent, render, waitFor } from "@barqjs/testing";

import { Button } from "@barqjs/ui/button";

import { ApprovalReview } from "./approval-review.tsx";
import { AttentionList } from "./attention-list.tsx";
import { CourseContents } from "./course-contents.tsx";
import { DnsRecords } from "./dns-records.tsx";
import { CopyPageActions, DocsLayout, PrevNextNav } from "./docs-layout.tsx";
import { EditingHold } from "./editing-hold.tsx";
import { FocusPicker, focusPosition } from "./focus-picker.tsx";
import { shortenHash } from "../lib/shorten-hash.ts";
import { HashDisplay } from "./hash-display.tsx";
import { KeyValueEditor, formatEnvText, parseEnvText } from "./key-value-editor.tsx";
import { MediaGrid } from "./media-grid.tsx";
import { PlanComparison, PricingPlans } from "./pricing-plans.tsx";
import { QrCode, QrVerificationCard } from "./qr-code.tsx";
import { encodeQrMatrix } from "./qr-encode.ts";
import { Rubric } from "./rubric.tsx";
import { ScaledPreview, previewFit } from "./scaled-preview.tsx";
import { MonthCalendarGrid, WeekScheduleGrid, buildMonthCells } from "./schedule-grid.tsx";
import { PasskeyManager, TwoFactorSetup } from "./security-settings.tsx";
import { SetupGuide } from "./setup-guide.tsx";
import { hydrates, settle } from "../test-arc.ts";
import { VersionCompare } from "./version-compare.tsx";

describe("extracted product patterns", () => {
  test("SetupGuide tracks progress, skippable steps, expandable content, and dismiss", async () => {
    const skipped: Array<[string, boolean]> = [];
    let dismissed = false;
    const screen = render(() => (
      <SetupGuide
        title="Workspace setup"
        steps={[
          { id: "a", title: "Create project", done: true },
          {
            id: "b",
            title: "Add monitor",
            done: false,
            content: <p>Run ferricheck init</p>,
          },
          { id: "c", title: "Custom domain", done: false, optional: true, skippable: true },
        ]}
        onSkip={(id, skip) => skipped.push([id, skip])}
        onDismiss={() => {
          dismissed = true;
        }}
      />
    ));
    expect(screen.container.textContent).toContain("1 of 3 completed");
    expect(screen.container.querySelector('[data-state="next"]')?.textContent).toContain(
      "Add monitor",
    );

    const detailsBtn = screen.getByRole("button", { name: "Details" });
    fireEvent.click(detailsBtn);
    await settle();
    expect(screen.container.textContent).toContain("Run ferricheck init");

    const skipBtn = screen.getByRole("button", { name: "Not needed" });
    fireEvent.click(skipBtn);
    expect(skipped).toEqual([["c", true]]);
    expect(dismissed).toBe(false);
    screen.unmount();

    function Arabic(props: ParentProps) {
      provideLocale("ar-EG");
      return <div dir="rtl">{props.children}</div>;
    }
    const rtl = render(() => (
      <Arabic>
        <SetupGuide
          title="إعداد مساحة العمل"
          steps={[
            { id: "a", title: "إنشاء مشروع", done: true },
            { id: "b", title: "إضافة مراقب", done: false },
            { id: "c", title: "نطاق مخصص", done: false },
          ]}
        />
      </Arabic>
    ));
    expect(rtl.container.textContent).toContain("١ of ٣ completed");
    expect(rtl.container.querySelector('[data-state="upcoming"]')?.textContent).toContain("٣");
    rtl.unmount();
  });

  test("AttentionList sorts items by severity and renders an empty state when empty without emptyTitle", () => {
    const empty = render(() => <AttentionList title="Needs attention" items={[]} />);
    expect(empty.container.querySelector('[data-slot="attention-list"]')?.textContent).toContain(
      "All clear",
    );
    empty.unmount();

    const screen = render(() => (
      <AttentionList
        title="Needs attention"
        items={[
          { id: "1", tone: "info", title: "Info item" },
          { id: "2", tone: "danger", title: "Urgent failure" },
          { id: "3", tone: "warning", title: "Expiring cert" },
        ]}
      />
    ));
    const items = [...screen.container.querySelectorAll('[data-slot="attention-list-item"]')];
    expect(items.map((el) => el.getAttribute("data-tone"))).toEqual(["danger", "warning", "info"]);
    screen.unmount();
  });

  test("FocusPicker updates coordinates via arrow keys and formats object-position", () => {
    expect(focusPosition({ x: 32.4, y: 71.8 })).toBe("32% 72%");
    expect(focusPosition(undefined)).toBe("50% 50%");

    let latest = { x: 50, y: 50 };
    const screen = render(() => (
      <FocusPicker
        src="data:image/gif;base64,R0lGODlhAQABAAAAACw="
        value={latest}
        onChange={(next) => {
          latest = next;
        }}
        hint="Use arrow keys to nudge"
      />
    ));
    const dot = screen.container.querySelector('[data-slot="focus-picker-dot"]') as HTMLElement;
    fireEvent.keyDown(dot, { key: "ArrowRight" });
    expect(latest).toEqual({ x: 55, y: 50 });
    fireEvent.keyDown(dot, { key: "ArrowUp", shiftKey: true });
    expect(latest).toEqual({ x: 55, y: 49 });
    screen.unmount();
  });

  test("MediaGrid supports range selection with Shift-click and Cmd+A", async () => {
    const [selected, setSelected] = createSignal<ReadonlySet<string>>(new Set());
    const items = [
      { id: "1", title: "Hero.jpg", url: null },
      { id: "2", title: "Banner.png", url: null },
      { id: "3", title: "Logo.svg", url: null },
    ];
    const screen = render(() => (
      <MediaGrid
        label="Media library"
        items={items}
        tile={{ src: (i) => i.url, title: (i) => i.title }}
        selection={{ selected: selected(), onChange: setSelected }}
      />
    ));
    const buttons = [...screen.container.querySelectorAll('[data-slot="media-grid-item"] button')];
    fireEvent.click(buttons[0]!);
    await settle();
    expect([...selected()]).toEqual(["1"]);

    fireEvent.click(buttons[2]!, { shiftKey: true });
    await settle();
    expect([...selected()].toSorted()).toEqual(["1", "2", "3"]);
    screen.unmount();
  });

  test("EditingHold, VersionCompare, DnsRecords, ApprovalReview, and ScaledPreview render cleanly", () => {
    const fit = previewFit({
      box: { width: 320, height: 180 },
      content: { width: 1280, height: 2400 },
      minShrink: 0.6,
    });
    expect(fit.scale).toBeCloseTo(0.25 * 0.6, 4);

    let approved = false;
    const screen = render(() => (
      <div>
        <EditingHold
          state="taken"
          holder="Amira"
          since="2 minutes ago"
          unsaved={{ onCopy: () => {}, onCompare: () => {} }}
        />
        <VersionCompare
          open={false}
          onOpenChange={() => {}}
          reason="stale"
          mine={<p>Mine</p>}
          saved={<p>Saved</p>}
          onKeepMine={() => {}}
          onKeepSaved={() => {}}
        />
        <DnsRecords
          records={[
            {
              type: "TXT",
              name: "_verify.example.com",
              value: "arc-token=abc123",
              ttl: "300",
              status: { label: "Verified", tone: "success" },
            },
          ]}
        />
        <ApprovalReview
          requester={{
            name: "Kadena Wallet",
            origin: "https://wallet.example.com",
            badge: "Verified",
          }}
          facts={[{ id: "net", term: "Network", details: "mainnet01" }]}
          groups={[
            {
              id: "caps",
              title: "Capabilities",
              items: [{ id: "tx", label: "(coin.TRANSFER alice bob 10.0)", mono: true }],
            },
          ]}
          onApprove={() => {
            approved = true;
          }}
          onDeny={() => {}}
        />
        <ScaledPreview width={800} height={200}>
          <div>Preview content</div>
        </ScaledPreview>
      </div>
    ));

    expect(screen.container.textContent).toContain("Amira took over editing");
    expect(screen.container.textContent).toContain("arc-token=abc123");
    expect(screen.container.textContent).toContain("Kadena Wallet");
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(approved).toBe(true);
    screen.unmount();
  });

  test("QrCode encodes valid ISO QR matrices (including long V14 URLs) and QrVerificationCard renders states", async () => {
    const mat = encodeQrMatrix("otpauth://totp/Arc:user@example.com?secret=JBSWY3DPEHPK3PXP");
    expect(mat.size).toBeGreaterThanOrEqual(29);
    expect(mat.modules.length).toBe(mat.size * mat.size);
    // Top-left 7x7 finder corner is always dark at (0,0) and light at (1,1).
    expect(mat.modules[0]).toBe(1);
    expect(mat.modules[mat.size + 1]).toBe(0);

    const longUrl = `openid4vp://authorize?client_id=owlid&nonce=${"a".repeat(260)}`;
    const largeMat = encodeQrMatrix(longUrl);
    expect(largeMat.size).toBeGreaterThanOrEqual(65);
    expect(largeMat.modules[0]).toBe(1);

    // EC Level H produces a denser symbol than M and preserves row-6/col-6 alignment
    // patterns on Version >= 7 (e.g. V7 centre at (6, 22) has dark border (4, 22) and
    // light inner ring (5, 22)).
    const v7H = encodeQrMatrix("x".repeat(62), "H");
    expect(v7H.size).toBe(45);
    expect(v7H.modules[4 * v7H.size + 22]).toBe(1);
    expect(v7H.modules[5 * v7H.size + 22]).toBe(0);
    expect(v7H.modules[6 * v7H.size + 22]).toBe(1);
    expect(v7H.modules[22 * v7H.size + 4]).toBe(1);
    expect(v7H.modules[22 * v7H.size + 5]).toBe(0);
    expect(v7H.modules[22 * v7H.size + 6]).toBe(1);

    // Over-capacity Level H payloads fall back to Level M instead of truncating.
    const fallback = encodeQrMatrix(`https://example.com/pair?p=${"a".repeat(210)}`, "H");
    expect(fallback.size).toBe(61);

    const screen = render(() => (
      <div>
        <QrCode value="https://barq.dev" size={160} />
        <QrVerificationCard
          value="openid4vp://verify?nonce=42"
          status="verified"
          hint="Credential verified"
        />
      </div>
    ));
    await waitFor(() =>
      expect(screen.container.querySelectorAll('[data-slot="qr-code"] svg path').length).toBe(2),
    );
    expect(screen.container.textContent).toContain("Verified");
    screen.unmount();
  });

  test("PasskeyManager, TwoFactorSetup, DocsLayout, PricingPlans, Rubric, CourseContents, and ScheduleGrid work interactively", async () => {
    const [picked, setPicked] = createSignal<Record<string, string | undefined>>({
      clarity: "good",
    });
    const cells = buildMonthCells(2026, 11, 1);
    expect(cells.length % 7).toBe(0);
    expect(cells.some((c) => c.iso === "2026-12-01" && c.inMonth)).toBe(true);

    const screen = render(() => (
      <div>
        <PasskeyManager
          passkeys={[
            {
              id: "pk1",
              name: "MacBook Touch ID",
              createdAt: "2026-11-01T10:00:00Z",
              synced: true,
            },
          ]}
          onAdd={() => {}}
          onRename={() => {}}
          onRemove={() => {}}
        />
        <TwoFactorSetup
          enabled={false}
          enrollment={{ uri: "otpauth://totp/Arc:demo?secret=ABCDEF", secret: "ABCDEF" }}
          onConfirm={() => {}}
        />
        <DocsLayout
          header={<h1>Getting Started</h1>}
          actions={<CopyPageActions markdown="# Getting Started" markdownHref="/docs.md" />}
          previous={{ title: "Overview", href: "/overview" }}
          next={{ title: "Theming", href: "/theming" }}
        >
          <p>Body prose</p>
        </DocsLayout>
        <PrevNextNav next={{ title: "Next", href: "/next" }} />
        <PricingPlans
          annualBadge="Save 20%"
          plans={[
            {
              id: "pro",
              name: "Pro",
              monthlyPrice: "$29",
              annualPrice: "$24",
              unit: "/ mo",
              highlighted: true,
              features: ["Unlimited checks"],
              cta: <Button>Start trial</Button>,
            },
          ]}
        />
        <PlanComparison
          plans={[{ id: "pro", label: "Pro" }]}
          groups={[
            {
              id: "core",
              title: "Core",
              features: [{ id: "sso", label: "SSO", values: { pro: true } }],
            },
          ]}
        />
        <Rubric
          criteria={[
            {
              id: "clarity",
              title: "Clarity",
              levels: [
                { id: "good", title: "Proficient", points: 8 },
                { id: "great", title: "Exemplary", points: 10 },
              ],
            },
          ]}
          selected={picked()}
          onSelect={(cId, lId) => setPicked((prev) => ({ ...prev, [cId]: lId }))}
        />
        <CourseContents
          label="Course outline"
          groups={[
            {
              id: "u1",
              title: "Unit 1",
              items: [
                {
                  id: "l1",
                  title: "Intro",
                  state: "done",
                  current: true,
                  length: "6 min",
                  parts: [{ id: "p1", title: "Welcome", time: "00:00", active: true }],
                },
              ],
            },
          ]}
        />
        <MonthCalendarGrid
          year={2026}
          month={11}
          today="2026-12-01"
          events={[
            { id: "e1", date: "2026-12-01", title: "Release", time: "10:00", tone: "success" },
          ]}
        />
        <WeekScheduleGrid
          label="On-call schedule"
          columns={[{ id: "mon", label: "Mon" }]}
          slots={[{ id: "am", label: "Morning", timeRange: "09:00–13:00" }]}
          entries={[{ id: "s1", columnId: "mon", slotId: "am", title: "Nadia", tone: "info" }]}
        />
      </div>
    ));

    expect(screen.container.textContent).toContain("8 / 10 pts");
    fireEvent.click(screen.getByRole("button", { name: /Exemplary/ }));
    await settle();
    expect(screen.container.textContent).toContain("10 / 10 pts");
    expect(screen.container.textContent).toContain("MacBook Touch ID");
    expect(screen.container.textContent).toContain("Getting Started");
    expect(screen.container.textContent).toContain("Release");
    screen.unmount();
  });

  test("HashDisplay and KeyValueEditor format, parse .env, and warn on duplicates", () => {
    expect(shortenHash("0x7a9f1234567890abcdef3e2b", 6, "middle")).toBe("0x7a9f…ef3e2b");
    expect(shortenHash("a1b2c3d4e5f6", 7, "prefix")).toBe("a1b2c3d");

    const parsed = parseEnvText(
      '# comment\nexport DATABASE_URL="postgres://localhost/app"\nAPI_KEY=xyz',
    );
    expect(parsed.map((e) => [e.key, e.value])).toEqual([
      ["DATABASE_URL", "postgres://localhost/app"],
      ["API_KEY", "xyz"],
    ]);
    expect(formatEnvText(parsed)).toBe("DATABASE_URL=postgres://localhost/app\nAPI_KEY=xyz");

    const screen = render(() => (
      <div>
        <HashDisplay value="0x7a9f1234567890abcdef3e2b" href="/tx/0x7a9f" />
        <KeyValueEditor
          title="Environment"
          entries={[
            { id: "1", key: "API_KEY", value: "s3cr3t", secret: true },
            { id: "2", key: "API_KEY", value: "dup" },
          ]}
          onChange={() => {}}
        />
      </div>
    ));
    expect(screen.container.textContent).toContain("0x7a9f…ef3e2b");
    expect(screen.container.textContent).toContain("Duplicate keys: API_KEY");
    screen.unmount();
  });

  test("all new patterns hydrate cleanly with zero SSR mismatches", async () => {
    const result = await hydrates(`
      import {
        ApprovalReview,
        AttentionList,
        CourseContents,
        DnsRecords,
        DocsLayout,
        EditingHold,
        FocusPicker,
        HashDisplay,
        KeyValueEditor,
        MediaGrid,
        MonthCalendarGrid,
        PasskeyManager,
        PricingPlans,
        QrCode,
        Rubric,
        ScaledPreview,
        SetupGuide,
        TwoFactorSetup,
        WeekScheduleGrid,
      } from "<arc>";
      export function Page() {
        return (
          <div>
            <SetupGuide title="Setup" steps={[{ id: "1", title: "First", done: false }]} />
            <AttentionList title="Alerts" items={[{ id: "1", tone: "warning", title: "Check SSL" }]} />
            <FocusPicker src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" value={{ x: 50, y: 50 }} onChange={() => {}} />
            <HashDisplay value="0x7a9f1234567890abcdef3e2b" />
            <KeyValueEditor entries={[{ id: "1", key: "NODE_ENV", value: "production" }]} onChange={() => {}} />
            <EditingHold state="held" holder="Nadia" since="5m ago" />
            <DnsRecords records={[{ type: "TXT", name: "@", value: "v=spf1" }]} />
            <MediaGrid label="Media" items={[{ id: "1", name: "Photo" }]} tile={{ src: () => null, title: (i) => i.name }} />
            <ApprovalReview requester={{ name: "App" }} onApprove={() => {}} onDeny={() => {}} />
            <ScaledPreview width={800} height={160}><div>Preview</div></ScaledPreview>
            <QrCode value="https://barq.dev" size={120} />
            <PasskeyManager passkeys={[]} />
            <TwoFactorSetup enabled={false} />
            <DocsLayout header={<h1>Docs</h1>}><p>Hi</p></DocsLayout>
            <PricingPlans plans={[{ id: "free", name: "Free", monthlyPrice: "$0", features: ["Core"] }]} />
            <Rubric criteria={[{ id: "c1", title: "Quality", levels: [{ id: "l1", title: "High", points: 10 }] }]} />
            <CourseContents label="Course" groups={[{ id: "g1", title: "Unit 1", items: [{ id: "i1", title: "Lesson 1", state: "open" }] }]} />
            <MonthCalendarGrid year={2026} month={11} events={[]} />
            <WeekScheduleGrid label="Week" columns={[{ id: "m", label: "Mon" }]} slots={[{ id: "s1", label: "AM" }]} entries={[]} />
          </div>
        );
      }
    `);
    expect(result.container.querySelector('[data-slot="setup-guide"]')).not.toBeNull();
    expect(result.container.querySelector('[data-slot="qr-code"] svg')).not.toBeNull();
    expect(result.container.querySelector('[data-slot="month-calendar-grid"]')).not.toBeNull();
    result.unmount();
  });

  test("a QR card's message or a grid's leading tiles given only sometimes fall back while absent", () => {
    const [folder, setFolder] = createSignal<string | undefined>(undefined);
    const screen = render(() => (
      <div>
        <QrVerificationCard
          value="openid4vp://verify?nonce=42"
          status="pending"
          message={folder() === undefined ? undefined : <>Open {folder()} on your phone</>}
        />
        <MediaGrid
          label="Media"
          items={[]}
          tile={{ src: () => null, title: () => "" }}
          leading={folder() === undefined ? undefined : <li>{folder()}</li>}
          empty={{ title: "Nothing uploaded" }}
        />
      </div>
    ));
    expect(screen.container.textContent).toContain("Scan the QR code with your mobile app");
    expect(screen.container.textContent).toContain("Nothing uploaded");
    expect(screen.container.querySelector('[data-slot="media-grid-list"]')).toBeNull();

    setFolder("Wallet");
    flush();
    expect(screen.container.textContent).toContain("Open Wallet on your phone");
    expect(screen.container.textContent).not.toContain("Scan the QR code");
    expect(screen.container.querySelector('[data-slot="media-grid-list"]')?.textContent).toContain(
      "Wallet",
    );
    screen.unmount();
  });

  test("a server's QR card and grid with their parts given conditionally are hydrated in place", async () => {
    const result = await hydrates(`
      import { MediaGrid, QrVerificationCard } from "<arc>";
      const shown = true;
      export function Page() {
        return (
          <div>
            <QrVerificationCard
              value="openid4vp://verify?nonce=42"
              status="pending"
              message={shown ? <span>Open the wallet</span> : undefined}
              hint={shown ? <span>It expires in a minute</span> : undefined}
            />
            <MediaGrid
              label="Media"
              items={[{ id: "1", name: "Photo" }]}
              tile={{ src: () => null, title: (i) => i.name }}
              leading={shown ? <li>Folder</li> : undefined}
            />
          </div>
        );
      }
    `);
    expect(result.container.textContent).toContain("Open the wallet");
    expect(result.container.textContent).toContain("It expires in a minute");
    expect(
      result.container.querySelector('[data-slot="media-grid-list"]')?.firstElementChild
        ?.textContent,
    ).toBe("Folder");
    result.unmount();
  });
});

describe("product patterns' parts on the server", () => {
  test("a server's setup guide and schedules with parts given conditionally are hydrated in place", async () => {
    const result = await hydrates(`
      import { MonthCalendarGrid, SetupGuide, WeekScheduleGrid } from "<arc>";
      export function Page() {
        return (
          <div>
            <SetupGuide
              title="Setup"
              steps={[{ id: "1", title: "First", done: true }]}
              finishedText={true ? <span>All set</span> : undefined}
            >
              {true ? <a href="/docs">Read the docs</a> : undefined}
            </SetupGuide>
            <MonthCalendarGrid
              year={2026}
              month={11}
              events={[]}
              actions={true ? <button type="button">Export</button> : undefined}
            />
            <WeekScheduleGrid
              label="Week"
              columns={[{ id: "m", label: "Mon" }]}
              slots={[{ id: "s1", label: "AM" }]}
              entries={[]}
              headerActions={true ? <button type="button">Swap</button> : undefined}
            />
          </div>
        );
      }
    `);
    expect(result.container.textContent).toContain("All set");
    const footer = result.container.querySelector('[data-slot="setup-guide-footer"]');
    expect(footer?.querySelector('a[href="/docs"]')).not.toBeNull();
    const buttons = [...result.container.querySelectorAll("header button")];
    expect(buttons.map((one) => one.textContent)).toEqual(["Export", "Swap"]);
    result.unmount();
  });

  test("VersionCompare waits on a saved version given only once it has loaded", async () => {
    const [loaded, setLoaded] = createSignal(false);
    const screen = render(() => (
      <VersionCompare
        open
        onOpenChange={() => {}}
        reason="stale"
        mine={<p>Mine</p>}
        saved={loaded() ? <p>Saved copy</p> : null}
        onKeepMine={() => {}}
        onKeepSaved={() => {}}
      />
    ));
    await settle();
    function keep(): HTMLButtonElement {
      return [...document.querySelectorAll("button")].find(
        (one) => one.textContent === "Keep saved version",
      ) as HTMLButtonElement;
    }
    function pane(): Element | null {
      return document.querySelector('[data-slot="version-compare-saved"]');
    }
    expect(keep().hasAttribute("disabled")).toBe(true);
    expect(pane()?.textContent).not.toContain("Saved copy");

    setLoaded(true);
    await settle();
    expect(keep().hasAttribute("disabled")).toBe(false);
    expect(pane()?.textContent).toContain("Saved copy");
    screen.unmount();
  });
});

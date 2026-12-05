import { describe, expect, test } from "bun:test";
import { createSignal } from "@barqjs/core";
import { ariaViolations, render, screen, user, within } from "@barqjs/testing";

import { type SymbolSection, SymbolPage } from "./symbol-page.tsx";
import { hydrates, settle } from "./test-arc.ts";

describe("SymbolPage", () => {
  test("facts first, a tab per section, the chosen member's body beside the list", async () => {
    let built = 0;
    const [count, setCount] = createSignal(1);
    function sections(): SymbolSection[] {
      return [
        {
          id: "code",
          label: "Code",
          content: () => {
            built++;
            return <pre>(module coin)</pre>;
          },
        },
        {
          id: "functions",
          label: "Functions",
          members: [
            {
              id: "transfer",
              name: "transfer",
              signature: "(sender:string receiver:string amount:decimal)",
              doc: "Moves coins",
              body: () => <p>form of transfer</p>,
            },
            {
              id: "details",
              name: "details",
              signature: "(account:string)",
              detail: `object{account-details} ${String(count())}`,
              body: () => <p>form of details</p>,
            },
          ],
        },
        {
          id: "capabilities",
          label: "Capabilities",
          members: [{ id: "GAS", name: "GAS", description: "managed" }],
        },
      ];
    }
    render(() => (
      <SymbolPage
        title="coin"
        icon={<svg data-testid="glyph" />}
        meta={["Module", "Chain 0", undefined, "Read 12:00"]}
        description="The KDA token."
        pinned={[{ id: "w", term: "(coin.details 'alice)", details: "1.0" }]}
        facts={[{ id: "hash", term: "Hash", details: "abc" }]}
        sections={sections()}
        defaultSection="code"
      />
    ));
    await settle();
    const tabs = screen.getAllByRole("tab").map((tab) => tab.textContent);
    expect(tabs).toEqual(["Overview", "Code", "Functions2", "Capabilities1"]);
    expect(screen.getByRole("heading", { name: "coin" })).toBeDefined();
    const meta = document.querySelector('[data-slot="symbol-page-meta"]');
    expect([...(meta?.children ?? [])].map((part) => part.textContent)).toEqual([
      "Module",
      "Chain 0",
      "Read 12:00",
    ]);
    expect(
      document.querySelector('[data-slot="symbol-page-icon"]')?.getAttribute("aria-hidden"),
    ).toBe("true");
    expect(document.querySelector('[data-slot="symbol-page-description"]')?.textContent).toBe(
      "The KDA token.",
    );
    expect(document.querySelector('[data-slot="badge"]')).toBeNull();
    expect(document.body.textContent).toContain("(coin.details 'alice)");
    expect(screen.getByRole("tab", { name: "Code" }).getAttribute("aria-selected")).toBe("true");

    await user.click(screen.getByRole("tab", { name: /Functions/ }));
    await settle();
    const member = document.querySelector('[data-slot="symbol-page-member"]');
    expect(member?.textContent).toBe("form of transfer");
    const list = screen.getByRole("grid", { name: "Functions" });
    await user.click(within(list).getAllByRole("row")[1] as HTMLElement);
    await settle();
    expect(member?.textContent).toBe("form of details");

    setCount(2);
    await settle();
    expect(list.textContent).toContain("object{account-details} 2");
    expect(built).toBe(1);

    const signature = within(list).getAllByRole("row")[0]?.querySelector("[title]");
    expect(signature?.getAttribute("title")).toBe(
      "(sender:string receiver:string amount:decimal) Moves coins",
    );

    await user.click(screen.getByRole("tab", { name: /Capabilities/ }));
    await settle();
    const capabilities = screen.getByRole("grid", { name: "Capabilities" });
    expect(capabilities.querySelector('[data-slot="list-item-meta"]')?.textContent).toBe("managed");
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("an aside at a tab's end, drawn while it returns something", async () => {
    render(() => (
      <SymbolPage
        title="registry"
        facts={[{ id: "address", term: "Address", details: "0x278c" }]}
        sections={[{ id: "code", label: "Code", content: () => <pre>circuit</pre> }]}
        aside={(section) => (section === "overview" ? <p>1 high finding</p> : undefined)}
      />
    ));
    await settle();
    const asides = [...document.querySelectorAll('[data-slot="symbol-page-aside"]')];
    expect(asides.map((one) => one.textContent)).toEqual(["1 high finding", ""]);
    expect(screen.getByRole("complementary").textContent).toBe("1 high finding");
  });

  test("no meta line, icon or description when none is given", async () => {
    render(() => <SymbolPage title="coin" meta={[undefined, ""]} sections={[]} />);
    await settle();
    expect(document.querySelector('[data-slot="symbol-page-meta"]')).toBeNull();
    expect(document.querySelector('[data-slot="symbol-page-icon"]')).toBeNull();
    expect(document.querySelector('[data-slot="symbol-page-description"]')).toBeNull();
  });

  test("says what it is waiting for in place of the tabs", async () => {
    render(() => (
      <SymbolPage
        title="coin"
        sections={[]}
        empty={{ heading: "Reading the module", description: "Its code comes from the chain." }}
      />
    ));
    await settle();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(document.body.textContent).toContain("Reading the module");
  });
});

describe("a symbol page hydrates", () => {
  test("its header's actions, given only sometimes", async () => {
    const result = await hydrates(`
      import { SymbolPage } from "<arc>";
      export function Page() {
        return (
          <SymbolPage
            title="coin"
            actions={true ? <button type="button">Watch</button> : undefined}
            sections={[]}
            empty={{ heading: "Reading the module" }}
          />
        );
      }
    `);
    expect(result.container.querySelector("header button")?.textContent).toBe("Watch");
    result.unmount();
  });

  test("its glyph, meta line, description and aside, given only sometimes", async () => {
    const result = await hydrates(`
      import { SymbolPage } from "<arc>";
      function page(shown) {
        return (
          <SymbolPage
            title="registry"
            icon={shown ? <svg /> : undefined}
            meta={["Compact 0.29.0", shown ? <code>0x278c</code> : undefined, "1 call"]}
            description={shown ? <span>A counter.</span> : undefined}
            facts={[{ id: "a", term: "Address", details: "0x278c" }]}
            aside={(section) => (shown && section === "overview" ? <p>Analysis</p> : undefined)}
            sections={[{ id: "code", label: "Code", content: () => <pre>code</pre> }]}
          />
        );
      }
      export function Page() {
        return (
          <>
            <div id="shown">{page(true)}</div>
            <div id="hidden">{page(false)}</div>
          </>
        );
      }
    `);
    const shown = result.container.querySelector("#shown");
    const hidden = result.container.querySelector("#hidden");
    expect(shown?.querySelector('[data-slot="symbol-page-meta"]')?.textContent).toBe(
      "Compact 0.29.00x278c1 call",
    );
    expect(hidden?.querySelector('[data-slot="symbol-page-meta"]')?.textContent).toBe(
      "Compact 0.29.01 call",
    );
    expect(shown?.querySelector('[data-slot="symbol-page-icon"]')).not.toBeNull();
    expect(hidden?.querySelector('[data-slot="symbol-page-icon"]')).toBeNull();
    expect(shown?.querySelector('[data-slot="symbol-page-description"]')?.textContent).toBe(
      "A counter.",
    );
    expect(hidden?.querySelector('[data-slot="symbol-page-description"]')).toBeNull();
    expect(shown?.querySelector('[data-slot="symbol-page-aside"]')?.textContent).toBe("Analysis");
    result.unmount();
  });
});

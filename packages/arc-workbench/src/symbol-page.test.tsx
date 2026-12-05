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
          members: [{ id: "GAS", name: "GAS", badges: ["managed"] }],
        },
      ];
    }
    render(() => (
      <SymbolPage
        title="coin"
        badges={["Module", "Chain 0"]}
        meta="Read 12:00"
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

    await user.click(screen.getByRole("tab", { name: /Capabilities/ }));
    await settle();
    expect(document.body.textContent).toContain("managed");
    expect(await ariaViolations(document.body)).toEqual([]);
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
});

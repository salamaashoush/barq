import { describe, expect, test } from "bun:test";

import { hydrates } from "../test-arc.ts";

describe("DocsLayout on the server", () => {
  test("its sidebar, header and contents are hydrated in place", async () => {
    const result = await hydrates(`
      import { DocsLayout } from "<arc>";
      export function Page() {
        return (
          <DocsLayout
            sidebar={true ? <nav>Guides</nav> : undefined}
            breadcrumbs={true ? <span>Docs</span> : undefined}
            header={true ? <h1>Install</h1> : undefined}
            actions={true ? <button type="button">Edit</button> : undefined}
            toc={true ? <a href="#setup">Setup</a> : undefined}
          >
            <p>Body</p>
          </DocsLayout>
        );
      }
    `);
    expect(result.container.querySelector('[data-slot="docs-sidebar"]')?.textContent).toBe(
      "Guides",
    );
    expect(result.container.querySelector('[data-slot="docs-toc"]')?.textContent).toBe("Setup");
    expect(result.container.querySelector("header h1")?.textContent).toBe("Install");
    result.unmount();
  });
});

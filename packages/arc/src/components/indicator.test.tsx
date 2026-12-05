import { describe, expect, test } from "bun:test";

import { hydrates } from "../test-arc.ts";

describe("Indicator on the server", () => {
  test("what it pins to, given as a part, is hydrated in place", async () => {
    const result = await hydrates(`
      import { Indicator } from "<arc>";
      export function Page() {
        return (
          <Indicator count={3}>{true ? <button type="button">Inbox</button> : undefined}</Indicator>
        );
      }
    `);
    expect(result.container.querySelector('[data-slot="indicator"] button')?.textContent).toBe(
      "Inbox",
    );
    expect(result.container.querySelector('[data-slot="indicator-badge"]')).not.toBeNull();
    result.unmount();
  });
});

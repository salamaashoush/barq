import { describe, expect, test } from "bun:test";
import { ariaViolations, render, screen } from "@barqjs/testing";

import { hydrates } from "../test-arc.ts";
import { Status } from "./status.tsx";

describe("Status", () => {
  test("says the state in words, with the dot hidden from assistive tech", async () => {
    render(() => (
      <Status tone="success" pulse>
        Operational
      </Status>
    ));
    const status = screen.getByText("Operational").closest('[data-slot="status"]') as HTMLElement;
    expect(status).not.toBeNull();
    expect(status.getAttribute("data-slot")).toBe("status");
    expect(status.getAttribute("data-tone")).toBe("success");
    const dot = status.querySelector('[data-slot="status-dot"]');
    expect(dot?.getAttribute("aria-hidden")).toBe("true");
    expect(dot?.hasAttribute("data-pulse")).toBe(true);
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("keeps mixed text and element children in a single label wrapper", () => {
    render(() => (
      <Status tone="danger">
        Expired <time>2 months ago</time>
      </Status>
    ));
    const status = document.querySelector('[data-slot="status"]') as HTMLElement;
    expect(status.children).toHaveLength(2);
    expect(status.textContent).toBe("Expired 2 months ago");
  });

  test("gives each tone and variant its own classes, and keeps the caller's", () => {
    render(() => (
      <>
        <Status tone="danger" variant="subtle" class="mine">
          Down
        </Status>
        <Status>Unknown</Status>
      </>
    ));
    const down = screen.getByText("Down").closest('[data-slot="status"]') as HTMLElement;
    const unknown = screen.getByText("Unknown").closest('[data-slot="status"]') as HTMLElement;
    expect(down.className).toContain("mine");
    expect(down.getAttribute("data-variant")).toBe("subtle");
    expect(unknown.getAttribute("data-tone")).toBe("neutral");
    expect(down.className).not.toBe(unknown.className);
  });
});

describe("a status's label on the server", () => {
  test("a server's status with a label given conditionally is hydrated in place", async () => {
    const result = await hydrates(`
      import { Status } from "<arc>";
      export function Page() {
        return <Status tone="success">{true ? <b>Online</b> : undefined}</Status>;
      }
    `);
    expect(result.container.querySelector("span > span > b")?.textContent).toBe("Online");
    result.unmount();
  });
});

import { describe, expect, test } from "bun:test";
import { createSignal, flush } from "@barqjs/core";
import { render } from "@barqjs/testing";

import { Hosts, mountHost } from "./hosts.tsx";

function drawn(id: string): number {
  return document.querySelectorAll(`[data-testid=${id}]`).length;
}

describe("Hosts", () => {
  test("a host is drawn once however many providers put a <Hosts /> on the page", () => {
    render(() => (
      <>
        <Hosts />
        <Hosts />
      </>
    ));
    mountHost(() => <p data-testid="once">asked</p>);
    flush();
    expect(drawn("once")).toBe(1);
  });

  test("the first <Hosts /> draws it, and the next takes over when it leaves", () => {
    const [outer, setOuter] = createSignal(true);
    const { container } = render(() => (
      <>
        <section>{outer() ? <Hosts /> : null}</section>
        <aside>
          <Hosts />
        </aside>
      </>
    ));
    mountHost(() => <p data-testid="moves">asked</p>);
    flush();
    expect(container.querySelector("section [data-testid=moves]")).not.toBeNull();
    expect(drawn("moves")).toBe(1);

    setOuter(false);
    flush();
    expect(container.querySelector("aside [data-testid=moves]")).not.toBeNull();
    expect(drawn("moves")).toBe(1);
  });
});

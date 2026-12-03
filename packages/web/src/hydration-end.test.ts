/**
 * `isHydrating` and `onHydrationEnd`, under Solid's names.
 *
 * `hydrate` is synchronous to its end, so "the end" is after it returns: a
 * callback registered while the claim is live must not run inside it, and one
 * registered when nothing is hydrating still runs, a microtask later.
 */

import { setHydrationSession } from "@barqjs/core/internal";
import { describe, expect, test } from "bun:test";

import { claimElement, withinElement } from "./hydration.ts";
import { hydrate, isHydrating, onHydrationEnd, render, template } from "./index.ts";

function microtask(): Promise<void> {
  return Promise.resolve();
}

describe("hydration state", () => {
  test("isHydrating is true only while the claim is live", () => {
    expect(isHydrating()).toBe(false);
    let during = false;
    const dispose = hydrate(() => {
      during = isHydrating();
      return document.createTextNode("claimed");
    }, document.createElement("div"));
    expect(during).toBe(true);
    expect(isHydrating()).toBe(false);
    dispose();
  });

  test("a callback registered while hydrating runs once, after hydrate returns", async () => {
    const order: string[] = [];
    const dispose = hydrate(() => {
      onHydrationEnd(() => order.push("end"));
      return document.createTextNode("claimed");
    }, document.createElement("div"));
    order.push("returned");
    expect(order).toEqual(["returned"]);
    await microtask();
    expect(order).toEqual(["returned", "end"]);
    await microtask();
    expect(order).toEqual(["returned", "end"]);
    dispose();
  });

  test("a render called while hydrating builds without claiming", () => {
    const overlay = document.createElement("div");
    let claiming = true;
    let stop: () => void = () => {};
    const dispose = hydrate(() => {
      stop = render(() => {
        claiming = isHydrating();
        return document.createTextNode("overlay");
      }, overlay);
      return document.createTextNode("claimed");
    }, document.createElement("div"));
    expect(claiming).toBe(false);
    expect(overlay.textContent).toBe("overlay");
    stop();
    dispose();
  });

  test("with nothing hydrating the callback still runs, a microtask later", async () => {
    let ran = false;
    onHydrationEnd(() => {
      ran = true;
    });
    expect(ran).toBe(false);
    await microtask();
    expect(ran).toBe(true);
  });

  test("hydrating a document skips foreign nodes inserted before <head> and <body>", () => {
    const doc = document.implementation.createHTMLDocument("ext");
    const extScript = doc.createElement("script");
    extScript.setAttribute("data-ext", "before-head");
    doc.documentElement.insertBefore(extScript, doc.head);

    const extStyle = doc.createElement("style");
    extStyle.setAttribute("data-ext", "before-body");
    doc.documentElement.insertBefore(extStyle, doc.body);

    const main = doc.createElement("main");
    main.textContent = "ok";
    doc.body.appendChild(main);

    const originalHtml = doc.documentElement;
    const originalHead = doc.head;
    const originalBody = doc.body;

    interface ClaimedNodes {
      head: Element | null;
      body: Element | null;
      main: Element | null;
    }
    const claimed: ClaimedNodes = {
      head: null,
      body: null,
      main: null,
    };

    const dispose = hydrate(() => {
      const html = claimElement("html");
      expect(html).toBe(originalHtml);
      withinElement(html!, () => {
        claimed.head = claimElement("head");
        claimed.body = claimElement("body");
        withinElement(claimed.body!, () => {
          claimed.main = claimElement("main");
        });
      });
      return html!;
    }, doc);

    expect(hydrate.report.recovered).toBe(false);
    expect(doc.documentElement).toBe(originalHtml);
    expect(claimed.head).toBe(originalHead);
    expect(claimed.body).toBe(originalBody);
    expect(claimed.main).toBe(main);
    expect(doc.documentElement.querySelector('script[data-ext="before-head"]')).toBe(extScript);
    expect(doc.documentElement.querySelector('style[data-ext="before-body"]')).toBe(extStyle);
    dispose();
  });

  test("claims is cleared after hydrate completes and after hydrate throws", () => {
    const view = template("<span></span>");
    const okContainer = document.createElement("div");
    const dispose = hydrate(() => view(), okContainer);
    dispose();

    const badContainer = document.createElement("div");
    expect(() =>
      hydrate(() => {
        throw new Error("boom");
      }, badContainer),
    ).toThrow("boom");

    const probeSession = {
      container: okContainer,
      marked: false,
      stack: [],
      mismatches: [],
      claimed: 0,
      ranges: 0,
      built: 0,
      taken: [],
      abandoned: null,
    };
    setHydrationSession(probeSession);
    try {
      view();
      expect(probeSession.built).toBe(0);
    } finally {
      setHydrationSession(null);
    }
  });
});

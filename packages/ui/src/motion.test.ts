/**
 * What the components animate, and what a page can turn off.
 *
 * shadcn's `transition-all` transitions every property that changes, so a
 * press that swaps a background, a border and a shadow paints for 150ms on the
 * main thread, and a kiosk on a small board pays that on every key.
 */

import { collectCss } from "@barqjs/css";
import { describe, expect, test } from "bun:test";

import { layerBody } from "../../css/src/test-layer.ts";
import * as components from "./index.ts";

void components;

describe("transitions", () => {
  test("every component names the properties it animates", () => {
    const css = layerBody(collectCss(), "barq.ui");
    expect(css.match(/transition-property:\s*all\b[^;}]*/g) ?? []).toEqual([]);
  });
});

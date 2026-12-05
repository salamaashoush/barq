import { collectCss } from "@barqjs/css";
import { describe, expect, test } from "bun:test";
import { box } from "@barqjs/ui/shared-box";
import { ring } from "@barqjs/ui/shared-ring";
import { text } from "@barqjs/ui/shared-text";

import { layerBody } from "../../../css/src/test-layer.ts";
import { reducedMotionGaps } from "../../../ui/src/test-motion.ts";
import { arcLayer } from "../layer.ts";
import {
  bg,
  control,
  edge,
  focus,
  gap,
  layout,
  motion,
  space,
  surface,
  target,
  tone,
  type,
} from "./index.ts";

function classesOf(group: string): string[] {
  return group.split(" ");
}

describe("arc's style", () => {
  test("composes ui's treatments rather than writing them again", () => {
    for (const one of classesOf(text.sm)) expect(classesOf(type.label)).toContain(one);
    for (const one of classesOf(text.medium)) expect(classesOf(type.label)).toContain(one);
    for (const one of classesOf(box.border)) expect(classesOf(edge.all)).toContain(one);
    expect(focus.visible).toBe(ring.focus);
  });

  test("puts its own rules in arc's layer", () => {
    const sheet = collectCss();
    expect(sheet).toContain("@layer barq.arc{");
    for (const one of classesOf(layout.row)) expect(sheet).toContain(`.${one}`);
  });

  test("spaces from the one token density changes", () => {
    expect(space.x4).toBe("calc(var(--spacing) * 4)");
    expect(collectCss()).toContain(`{row-gap:${space.x2}}`);
    expect(classesOf(gap[2]).length).toBe(2);
  });

  test("a surface is one box: its fill, its edge and its corner", () => {
    for (const one of classesOf(edge.all)) expect(classesOf(surface.card)).toContain(one);
  });

  test("motion stops under reduced motion and touch targets grow under a coarse pointer", () => {
    const sheet = collectCss();
    expect(sheet).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\{\.[\w-]+\{transition-duration:0s\}/,
    );
    expect(sheet).toMatch(
      /@media \(pointer: coarse\)\{\.[\w-]+\{min-block-size:var\(--touch-target, 2\.75rem\)\}/,
    );
    expect(classesOf(motion.colours).length).toBeGreaterThan(2);
    expect(classesOf(target.size).length).toBe(4);
  });

  test("a meter's track is a token, so a palette chosen by any selector reaches it", () => {
    const rules = collectCss();
    for (const one of classesOf(bg.meterTrack)) {
      expect(rules).toContain(`.${one}{background-color:var(--meter-track, var(--border))}`);
      expect(rules).not.toMatch(new RegExp(`\\.dark[^{]*\\.${one}`));
    }
  });

  test('a page\'s data-motion="reduced" stops what the system setting stops', async () => {
    await import("../index.ts");
    expect(reducedMotionGaps(layerBody(collectCss(), "barq.arc"))).toEqual([]);
  });

  test("a box of segments is an input's height, its own height replacing a target's", () => {
    const sheet = collectCss();
    const rules = classesOf(control.segmented).map((one) => {
      const at = sheet.indexOf(`.${one}{`);
      return sheet.slice(at, sheet.indexOf("}", at) + 1);
    });
    expect(rules.filter((rule) => rule.includes("min-height"))).toEqual([]);
    const heights = rules
      .filter((rule) => rule.includes("min-block-size"))
      .map((rule) => rule.slice(rule.indexOf("min-block-size:"), -1));
    expect(heights).toEqual([
      `min-block-size:${space.x8}`,
      "min-block-size:var(--touch-target, 2.75rem)",
    ]);
  });

  test("a bare control takes the size composed after it", () => {
    const sheet = collectCss();
    function ruleOf(one: string): string {
      const at = sheet.indexOf(`.${one}{`);
      return sheet.slice(at, sheet.indexOf("}", at) + 1);
    }
    expect(classesOf(control.bare).filter((one) => ruleOf(one).includes("{font:"))).toEqual([]);
    const composed = classesOf(arcLayer(control.bare, type.meta));
    for (const one of classesOf(type.meta)) expect(composed).toContain(one);
    expect(composed.filter((one) => ruleOf(one).includes("font-size:inherit"))).toEqual([]);
  });

  test("a tone sets the three properties its children draw in", () => {
    expect(collectCss()).toContain("--arc-tone-subtle:var(--success-subtle)");
    expect(classesOf(tone.success).length).toBe(3);
  });
});

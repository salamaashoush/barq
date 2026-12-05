/**
 * Every declaration a stylesheet writes under `prefers-reduced-motion: reduce`
 * that it does not also write under `data-motion="reduced"`, so a page with no
 * system setting to read (a kiosk) can stop the same motion.
 */
export function reducedMotionGaps(sheet: string): string[] {
  const open = "@media (prefers-reduced-motion: reduce){";
  const underQuery: string[] = [];
  for (let at = sheet.indexOf(open); at >= 0; at = sheet.indexOf(open, at + 1)) {
    let depth = 1;
    let index = at + open.length;
    for (; index < sheet.length && depth > 0; index++) {
      if (sheet[index] === "{") depth++;
      else if (sheet[index] === "}") depth--;
    }
    const block = sheet.slice(at + open.length, index - 1);
    for (const rule of block.matchAll(/\{([^{}]*)\}/g)) underQuery.push(rule[1] ?? "");
  }
  const underAttribute = new Set(
    [...sheet.matchAll(/([^{}]*)\{([^{}]*)\}/g)]
      .filter((rule) => (rule[1] ?? "").includes('[data-motion="reduced"]'))
      .map((rule) => rule[2] ?? ""),
  );
  return underQuery.filter((body) => !underAttribute.has(body));
}

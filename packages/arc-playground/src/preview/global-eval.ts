/**
 * Runs code in the realm's global scope, as the browser's own console prompt
 * does: an indirect `eval`, so the code sees globals and none of this module.
 */
export function globalEval(code: string): unknown {
  const indirect = eval;
  return indirect(code);
}

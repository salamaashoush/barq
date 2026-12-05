/**
 * Which interaction a pointer belongs to, when more than one could take it.
 *
 * `move` takes its pointer at `pointerdown`, since a slider thumb has to move
 * at once. A pan waits for its slop, so it is still deciding when `move`
 * takes the pointer, and a pan on an ancestor (a pager around a slider) must
 * then let go of it. Pans nested in each other (a horizontal pager in a
 * vertical drawer) all wait on one pointer; the innermost whose axis the
 * pointer moves along takes it, and the others forget it.
 */

export type Verdict = "pan" | "browser" | "wait";

export interface Candidate {
  /** Whether this move makes the pointer this candidate's, the browser's, or neither yet. */
  decide(event: PointerEvent): Verdict;
  recognise(event: PointerEvent): void;
  forget(): void;
}

const claimed = new Set<number>();
// Per pointer, in the order the capture-phase `pointerdown` reached them:
// outermost first.
const waiting = new Map<number, Candidate[]>();
let decided: Event | null = null;

/** `move` takes `pointerId`: no pan will recognise it. */
export function claimPointer(pointerId: number): void {
  claimed.add(pointerId);
  const candidates = waiting.get(pointerId);
  waiting.delete(pointerId);
  for (const candidate of candidates ?? []) candidate.forget();
}

export function releasePointer(pointerId: number): void {
  claimed.delete(pointerId);
}

/** Wait on `pointerId`; answers false when it is already claimed. */
export function enlist(pointerId: number, candidate: Candidate): boolean {
  if (claimed.has(pointerId)) return false;
  const candidates = waiting.get(pointerId) ?? [];
  candidates.push(candidate);
  waiting.set(pointerId, candidates);
  return true;
}

export function withdraw(pointerId: number, candidate: Candidate): void {
  const candidates = waiting.get(pointerId);
  if (candidates === undefined) return;
  const index = candidates.indexOf(candidate);
  if (index >= 0) candidates.splice(index, 1);
  if (candidates.length === 0) waiting.delete(pointerId);
}

/**
 * Settle the pointer behind `event` among the candidates waiting on it,
 * innermost first. Every waiting pan hears the same move, and the first to
 * call this decides for all of them.
 */
export function arbitrate(event: PointerEvent): void {
  if (event === decided) return;
  decided = event;
  const candidates = waiting.get(event.pointerId);
  if (candidates === undefined) return;
  for (let index = candidates.length - 1; index >= 0; index--) {
    const candidate = candidates[index] as Candidate;
    const verdict = candidate.decide(event);
    if (verdict === "wait") continue;
    candidates.splice(index, 1);
    if (verdict === "browser") {
      candidate.forget();
      continue;
    }
    waiting.delete(event.pointerId);
    for (const other of candidates) other.forget();
    candidate.recognise(event);
    return;
  }
  if (candidates.length === 0) waiting.delete(event.pointerId);
}

/**
 * The stylesheet that tells a touch screen which gestures are the page's.
 *
 * A pressable element keeps panning and pinch zoom, which keeps a double tap
 * from waiting 300ms for a zoom. `touch-action: manipulation` is supposed to
 * be equivalent, but in WebKit it stops `pointercancel` firing on scroll, which
 * is how a press knows it was abandoned.
 *
 * A pan takes its own axis from the browser, or both: once the browser has
 * claimed a touch as a scroll the page never sees it move. The pan rules come
 * after the press rule in one layer, so an element that is both pans. Being an
 * anonymous layer prepended to `<head>` it is the lowest there is, and a
 * component's own `touch-action` wins over it.
 */

export const PRESSABLE_ATTRIBUTE = "data-barq-pressable";
export const PAN_ATTRIBUTE = "data-pan";
const STYLE_ID = "barq-aria-touch-action-style";

export function installTouchActionStyle(doc: Document): void {
  if (doc.head === null || doc.getElementById(STYLE_ID) !== null) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  const nonce = doc.querySelector<HTMLMetaElement>('meta[property="csp-nonce"]')?.content;
  if (nonce !== undefined && nonce !== "") style.nonce = nonce;
  style.textContent =
    `@layer{[${PRESSABLE_ATTRIBUTE}]{touch-action:pan-x pan-y pinch-zoom}` +
    `[${PAN_ATTRIBUTE}="x"]{touch-action:pan-y pinch-zoom}` +
    `[${PAN_ATTRIBUTE}="y"]{touch-action:pan-x pinch-zoom}` +
    `[${PAN_ATTRIBUTE}="both"]{touch-action:none}}`;
  doc.head.prepend(style);
}

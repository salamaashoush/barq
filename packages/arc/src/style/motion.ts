import { on } from "@barqjs/ui/conditions";

import { arcLayer as arc } from "../layer.ts";
import { motionTokens } from "./tokens.ts";

/** No duration under reduced motion, the system's or the page's `data-motion="reduced"`. */
const still = arc({
  transitionDuration: { [on.reducedMotion]: "0s", [on.reducedMotionRoot]: "0s" },
});

/** The quick duration, gone under reduced motion, on the standard curve. */
const quick = arc(still, {
  transitionDuration: motionTokens.fast,
  transitionTimingFunction: motionTokens.standard,
});

/**
 * Movement, which stops under reduced motion: the duration goes to nothing
 * rather than the transition going away, so a state still lands.
 */
export const motion = {
  colours: arc(quick, { transitionProperty: "color, background-color, border-color, box-shadow" }),
  transform: arc(quick, { transitionProperty: "rotate, scale, translate, transform" }),
  /** For something arriving: the emphasized curve, which decelerates into place. */
  enter: arc(still, {
    transitionDuration: motionTokens.base,
    transitionTimingFunction: motionTokens.emphasized,
  }),
};

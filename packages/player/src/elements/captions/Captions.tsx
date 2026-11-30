import type { Placement, ResolvedState } from "@uberscene/sdk/resolver";

import { captionsContent } from "./content";

export interface CaptionsProps {
  readonly placement: Placement;
  readonly state: ResolvedState;
  readonly time: number;
  /** The ids of the nested elements that place it (`ElementProps.scope`). */
  readonly scope?: string | undefined;
}

/** The active caption lines, positioned by the captions style; karaoke colours words by their timing. */
export function Captions(p: CaptionsProps) {
  return captionsContent(p);
}

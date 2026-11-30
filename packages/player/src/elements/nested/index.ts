// The player's part of a `<Nested>` that the engine asks: how it is heard, and the scene it draws. It is painted by
// its canvas ops, and its scene's overlays are drawn as DOM over them.
import type { PlayerElement } from "../element";
import { nestedSound } from "./sound";

export const nested: PlayerElement<"nested"> = {
  kind: "nested",
  sound: nestedSound,
  scene: (placement, resolveNested) => resolveNested(placement),
};

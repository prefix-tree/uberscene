// The SDK's part of a `<Nested>`: its scene is its source (`scene.ts`); its one action of its own, writing its scene's
// tracks into the file, is in `actions.ts`.
import type { SdkElement } from "../element";
import { nestedAsset, nestedAssetId, sceneOf } from "./scene";

export const nested: SdkElement<"nested"> = {
  kind: "nested",
  // Its scene is its source, at the scene's own size and rate when the scene is a whole composition.
  madeSource: {
    id: (node) => (sceneOf(node) ? nestedAssetId(node.id) : undefined),
    asset: nestedAsset,
  },
};

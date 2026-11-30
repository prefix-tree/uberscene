// The SDK's part of a `<Nested>`: its scene is its source (`scene.ts`); its one action of its own, writing its scene's
// tracks into the file, is in `actions.ts`.
import type { SdkElement } from "../element";
import { nestedAsset, nestedAssetId } from "./scene";

export const nested: SdkElement<"nested"> = {
  kind: "nested",
  // Its scene is its source: a scene read from a file (`of="file:…"`) has no loader yet, so it has none.
  madeSource: {
    id: (node) => (typeof node.props.of === "function" ? nestedAssetId(node.id) : undefined),
    asset: nestedAsset,
  },
};

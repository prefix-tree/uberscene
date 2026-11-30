// A nested sequence's scene as a source: an asset made for each `<Nested of={Scene}>`, as long as the scene, so the
// resolver reads its `in`, `out` and length, and the player its time and sound, as it does a clip's.
import type { AssetEntry, AssetManifest } from "../../manifest/types";
import { resolveScene, type SceneFn } from "../../resolve/scene";
import type { CollectedNode } from "../../resolve/tree";
import type { MadeComposition } from "../element";

/** The id of the asset made for a nested sequence's scene. */
export function nestedAssetId(id: string): string {
  return `nested:${id}`;
}

/** The scene a nested sequence calls, or undefined for one read from a file (`of="file:…"`, which has no loader yet). */
export function sceneOf(node: CollectedNode): SceneFn | undefined {
  const of = node.props.of;
  return typeof of === "function" ? (of as SceneFn) : undefined;
}

/** A scene's length, by scene and by the props it was called with (it may read them), and the composition it is in. */
const lengths = new WeakMap<SceneFn, Map<string, number>>();

/** The asset a nested sequence plays: a video as long as its scene, at the composition's size and rate. */
export function nestedAsset(
  node: CollectedNode,
  composition: MadeComposition,
  manifest: AssetManifest,
): AssetEntry | undefined {
  const scene = sceneOf(node);
  if (!scene) return undefined;
  const key = JSON.stringify([composition, node.props], (_, v: unknown) => (typeof v === "function" ? undefined : v));
  let known = lengths.get(scene);
  if (!known) lengths.set(scene, (known = new Map()));
  let duration = known.get(key);
  if (duration === undefined) {
    duration = resolveScene(scene, node.props, composition, manifest).composition.duration;
    known.set(key, duration);
  }
  const id = nestedAssetId(node.id);
  return { id, kind: "video", duration, fps: composition.fps, width: composition.width, height: composition.height };
}

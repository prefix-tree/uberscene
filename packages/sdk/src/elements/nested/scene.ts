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

/** The scene a nested sequence calls, or undefined when `of` is not a component (a schema error says the fix). */
export function sceneOf(node: CollectedNode): SceneFn | undefined {
  const of = node.props.of;
  return typeof of === "function" ? (of as SceneFn) : undefined;
}

/** What a scene plays as: its length, and the frame size and rate it is drawn at. */
interface SceneFacts {
  readonly duration: number;
  readonly fps: number;
  readonly width: number;
  readonly height: number;
}

/** A scene's facts, by scene and by the props it was called with (it may read them), and the composition it is in. */
const facts = new WeakMap<SceneFn, Map<string, SceneFacts>>();

/**
 * The asset a nested sequence plays: a video as long as its scene, at the size and rate the scene is drawn at. That
 * is the outer composition's for a scene of tracks, and the scene's own for one that is a whole `<Composition>`.
 */
export function nestedAsset(
  node: CollectedNode,
  composition: MadeComposition,
  manifest: AssetManifest,
): AssetEntry | undefined {
  const scene = sceneOf(node);
  if (!scene) return undefined;
  const key = JSON.stringify([composition, node.props], (_, v: unknown) => (typeof v === "function" ? undefined : v));
  let known = facts.get(scene);
  if (!known) facts.set(scene, (known = new Map()));
  let fact = known.get(key);
  if (!fact) {
    const { duration, fps, width, height } = resolveScene(scene, node.props, composition, manifest).composition;
    fact = { duration, fps, width, height };
    known.set(key, fact);
  }
  return { id: nestedAssetId(node.id), kind: "video", ...fact };
}

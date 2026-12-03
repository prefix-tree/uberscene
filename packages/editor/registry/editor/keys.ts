import {
  type CurveBlend,
  capabilitiesOf,
  curveAt,
  frameStartSeconds,
  type KeyPath,
  keyPathOf,
  keyPathsOf,
  nearestFrame,
  tidySeconds,
} from "@uberscene/kit/schema";
import { type ResolvedState, secondsSinceStart, startSeconds, timelineRows } from "@uberscene/sdk";

/** One key as the lane draws it and the key actions name it. */
export interface LaneKey {
  /** Its time as written: seconds into the element, or into the video for a value on the video's clock. */
  readonly at: number;
  /** Seconds of the finished video, where its diamond is drawn. */
  readonly time: number;
  readonly value: unknown;
  readonly easing?: string;
}

/** A keyed value of one element or of one of its masks: its keys, and the generator over them if it has one. */
export interface Lane {
  /** Whose value it is: the element, or a mask of it. The key actions name this id. */
  readonly element: string;
  /** What the timeline calls it: `opacity`, or `m1 · opacity` for a mask's. */
  readonly label: string;
  /** Where the value is written on the element: `transform.opacity`, `box.x`, `effects.0.radius`. */
  readonly path: string;
  readonly keys: readonly LaneKey[];
  /** The generator written at the path (`{ type: "wiggle", amount: 2 }`), as the file has it. */
  readonly generator?: Readonly<Record<string, unknown>>;
}

/** A key, or the generator of a lane, picked on the timeline. */
export type KeyPick =
  | { readonly element: string; readonly path: string; readonly at: number }
  | { readonly element: string; readonly path: string; readonly generator: true };

/** The value at `path` in an element's written props (`transform.opacity`, `effects.0.radius`). */
export function readPath(props: Readonly<Record<string, unknown>> | undefined, path: string): unknown {
  let at: unknown = props;
  for (const part of path.split(".")) {
    if (at === null || typeof at !== "object") return undefined;
    at = (at as Record<string, unknown>)[part];
  }
  return at;
}

const kindOf = (state: ResolvedState, id: string) => state.items.get(id)?.kind;

/** The last part of a path that is not an index: what names it in the room a lane has (`opacity`, `radius`). */
const shortName = (path: string): string =>
  path
    .split(".")
    .filter((part) => !/^\d+$/.test(part))
    .pop() ?? path;

/** Whether an item is held inside its element and has values of its own that take keys: a mask. */
function isKeyedHeld(state: ResolvedState, id: string): boolean {
  const kind = kindOf(state, id);
  return kind !== undefined && capabilitiesOf(kind).placementScope === "child" && keyPathsOf(kind).length > 0;
}

/** The items an element holds whose own values take keys (its masks), in file order. */
export function keyedChildrenOf(state: ResolvedState, id: string): readonly string[] {
  return (state.items.get(id)?.children ?? []).filter((child) => isKeyedHeld(state, child));
}

/** The item whose clock a key on `id` runs on: a mask's keys run on its element's. */
function clockOf(state: ResolvedState, id: string) {
  const item = state.items.get(id);
  return item?.parent && isKeyedHeld(state, id) ? state.items.get(item.parent) : item;
}

/** How a path's value moves between keys, and whose clock its keys run on. */
function pathOf(state: ResolvedState, id: string, path: string): KeyPath | undefined {
  const kind = kindOf(state, id);
  return kind === undefined ? undefined : keyPathOf(kind, path);
}

/** Every keyed value and generator of an element, in the order its rows list them. */
export function lanesOf(state: ResolvedState, id: string): readonly Lane[] {
  const rows = timelineRows(state);
  const props = state.tree.byId.get(id)?.props;
  const lanes = new Map<string, { keys: LaneKey[]; generator?: Readonly<Record<string, unknown>> }>();
  const lane = (path: string) => {
    let l = lanes.get(path);
    if (!l) lanes.set(path, (l = { keys: [] }));
    return l;
  };
  for (const row of rows.keyframes) {
    if (row.element !== id) continue;
    const item = state.items.get(row.id);
    const at = item && "at" in item.props ? item.props.at : undefined;
    if (!item || typeof at !== "number") continue;
    lane(row.property).keys.push({
      at,
      time: startSeconds(item),
      value: row.value,
      ...(row.easing !== undefined ? { easing: row.easing } : {}),
    });
  }
  for (const row of rows.generators) {
    if (row.element !== id) continue;
    const written = readPath(props, row.property);
    lane(row.property).generator =
      written !== null && typeof written === "object" && !Array.isArray(written)
        ? (written as Record<string, unknown>)
        : { type: row.type, ...row.params };
  }
  const label = (path: string) => (isKeyedHeld(state, id) ? `${id} · ${shortName(path)}` : shortName(path));
  return [...lanes].map(([path, l]) => ({
    element: id,
    label: label(path),
    path,
    keys: l.keys.sort((a, b) => a.at - b.at),
    ...(l.generator ? { generator: l.generator } : {}),
  }));
}

/** The lanes under a selected element: its own, then each of its masks', in file order. */
export function timelineLanesOf(state: ResolvedState, id: string): readonly Lane[] {
  return [...lanesOf(state, id), ...keyedChildrenOf(state, id).flatMap((child) => lanesOf(state, child))];
}

/**
 * The time a key at `seconds` of the video is written at: on the frame nearest it, as seconds into the element, or
 * into the video for a value on the video's clock (a camera's). A mask's key is written on its element's clock.
 * Never before 0.
 */
export function keyTime(state: ResolvedState, id: string, path: string, seconds: number): number {
  const { rate } = state.composition;
  const onFrame = frameStartSeconds(nearestFrame(Math.max(0, seconds), rate), rate);
  const item = clockOf(state, id);
  if (!item || pathOf(state, id, path)?.clock === "video") return tidySeconds(onFrame);
  return tidySeconds(Math.max(0, secondsSinceStart(item, onFrame)));
}

/**
 * What the picture shows for a transform value nothing writes and the schema gives no default for. A box's place has
 * none here: where an unplaced element stands is worked out from its layout, so a first key there would move it.
 */
const DRAWN_UNWRITTEN: Readonly<Record<string, number>> = {
  "transform.rotation": 0,
  "transform.opacity": 1,
  "transform.borderRadius": 0,
};

/** What the value at `path` is at `at` (written time): between its keys, or what is written when it has none. */
export function valueAt(state: ResolvedState, id: string, path: string, at: number, lane?: Lane): unknown {
  const blend: CurveBlend = pathOf(state, id, path)?.blend ?? "number";
  if (lane && lane.keys.length > 0) return curveAt(lane.keys, at, undefined, blend);
  const written = readPath(state.tree.byId.get(id)?.props, path);
  if (written !== undefined && (typeof written !== "object" || Array.isArray(written))) return written;
  return pathOf(state, id, path)?.missing ?? DRAWN_UNWRITTEN[path];
}

/**
 * The element's values that can take keys and have none yet: what a new lane can start on. A value with nothing
 * written and no default is left out, since its first key would have no value to start from.
 */
export function newLanes(state: ResolvedState, id: string, lanes: readonly Lane[]): readonly string[] {
  const kind = kindOf(state, id);
  if (kind === undefined) return [];
  const taken = new Set(lanes.map((l) => l.path));
  return keyPathsOf(kind)
    .map((k) => k.path)
    .filter((path) => !taken.has(path) && valueAt(state, id, path, 0) !== undefined);
}

/** Whether `pick` names the key at `at` on `path`. */
export const picks = (pick: KeyPick | null, element: string, path: string, at?: number): boolean =>
  pick !== null &&
  pick.element === element &&
  pick.path === path &&
  (at === undefined ? "generator" in pick : "at" in pick && Math.abs(pick.at - at) <= 1e-9);

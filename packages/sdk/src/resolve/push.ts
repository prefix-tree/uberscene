import {
  capabilitiesOf,
  type DrawRect,
  depthFactor,
  depthView,
  type ElementBox,
  type FitMode,
  type KindWith,
  placeBox,
} from "@uberscene/kit/schema";

import { restSizeOf } from "../elements";
import { hasProp, type PlacementMap } from "../elements/placement";
import { type AssetManifest, lookupAsset } from "../manifest/types";
import { S, T } from "../time";
import { followOf } from "./follow";
import type { RefGraph } from "./refs";
import type { Placement, ResolvedTrack } from "./resolve";

/** A camera's `push` as the schema parses it. */
export interface PushSpec {
  readonly on: readonly string[];
  readonly keep?: readonly string[] | undefined;
  readonly margin?: number | undefined;
  readonly duration: number;
  readonly easing: string;
}

/** One key of a camera value the push makes: `value` at `at` seconds of the video. */
export interface PushKey {
  readonly field: "x" | "y" | "zoom";
  readonly at: number;
  readonly value: number;
  readonly easing?: string;
}

interface Frame {
  readonly width: number;
  readonly height: number;
}

interface View {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

const round = (v: number): number => Math.round(v * 1000) / 1000;

/**
 * Where an element stands when it starts, in composition pixels, by the rule every element is placed by. Footage is
 * its asset fitted into its `box`; a shape is its `width` and `height`; anything else is its `box` when that has a
 * size, and the point at its `box.x`, `box.y` when it does not (its real size is only known once it is drawn).
 * Its own keys, scale and rotation are not followed. An overlay with a `follow` stands in the rest box of the one it
 * follows.
 */
export function restBox(
  item: Placement,
  frame: Frame,
  manifest: AssetManifest,
  items: ReadonlyMap<string, Placement>,
  seen: ReadonlySet<string> = new Set(),
): DrawRect {
  const leader = items.get(followOf(item) ?? "");
  if (leader && !seen.has(leader.id)) {
    const space = restBox(leader, frame, manifest, items, new Set([...seen, item.id]));
    const own = ownRestBox(item, { width: space.w, height: space.h }, manifest);
    return { ...own, x: own.x + space.x, y: own.y + space.y };
  }
  return ownRestBox(item, frame, manifest);
}

export function ownRestBox(item: Placement, frame: Frame, manifest: AssetManifest): DrawRect {
  const box: ElementBox | undefined = hasProp(item, "box") ? item.props.box : undefined;
  const sized = (width: number, height: number, fit: FitMode): DrawRect =>
    placeBox(frame, { width, height }, fit, box).rect;
  // A kind whose props say its size (a shape) stands at that size, the one it is drawn at.
  const rest = restSizeOf(item);
  if (rest) return sized(rest.width, rest.height, "none");
  if (item.source) {
    const asset = lookupAsset(manifest, item.source.asset);
    const fit: FitMode = (hasProp(item, "fit") ? item.props.fit : undefined) ?? "contain";
    return sized(asset?.width ?? frame.width, asset?.height ?? frame.height, fit);
  }
  if (box?.width !== undefined && box.height !== undefined) return sized(box.width, box.height, "none");
  return { x: box?.x ?? frame.width / 2, y: box?.y ?? frame.height / 2, w: 0, h: 0 };
}

const union = (a: DrawRect, b: DrawRect): DrawRect => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};

/**
 * The view that holds `held` inside the margin, moved as little as it can be from `from`: the zoom pulls back only
 * when `held` cannot fit, and each axis pans the shortest way that brings `held` inside.
 */
function leastMove(from: View, held: DrawRect, frame: Frame, margin: number): View {
  const roomW = Math.max(1, frame.width - 2 * margin);
  const roomH = Math.max(1, frame.height - 2 * margin);
  const fits = Math.min(held.w > 0 ? roomW / held.w : Infinity, held.h > 0 ? roomH / held.h : Infinity);
  const zoom = Math.min(from.zoom, fits);
  // What the view shows inside the margin, in composition pixels, is this far each side of its centre.
  const halfW = roomW / 2 / zoom;
  const halfH = roomH / 2 / zoom;
  const axis = (centre: number, low: number, size: number, half: number): number =>
    // The centre may sit anywhere from "held's far edge at the margin" to "held's near edge at the margin".
    Math.min(Math.max(centre, low + size - half), low + half);
  const cx = axis(frame.width / 2 + from.x, held.x, held.w, halfW);
  const cy = axis(frame.height / 2 + from.y, held.y, held.h, halfH);
  return { x: round(cx - frame.width / 2), y: round(cy - frame.height / 2), zoom: round(zoom) };
}

/** What must stay in view on tracks of one depth: their boxes as one, and how much of the camera's move reaches them. */
interface Held {
  readonly factor: number;
  readonly box: DrawRect;
}

/** The camera `x` (or `y`) values that hold one group inside the margin on one axis, at camera zoom `zoom`. */
function span(held: Held, zoom: number, low: number, size: number, room: number, middle: number): [number, number] {
  // What the group's own view shows inside the margin is this far each side of its centre, which sits at
  // `middle + x × factor`.
  const half = room / 2 / depthView({ x: 0, y: 0, zoom }, held.factor).zoom;
  return [(low + size - half - middle) / held.factor, (low + half - middle) / held.factor];
}

/** The values every group allows on one axis: empty (`low > high`) when no one pan holds them all. */
function allowed(
  groups: readonly Held[],
  zoom: number,
  frame: Frame,
  margin: number,
  axis: "x" | "y",
): [number, number] {
  const length = axis === "x" ? frame.width : frame.height;
  const room = Math.max(1, length - 2 * margin);
  let low = -Infinity;
  let high = Infinity;
  for (const g of groups) {
    const [a, b] =
      axis === "x"
        ? span(g, zoom, g.box.x, g.box.w, room, length / 2)
        : span(g, zoom, g.box.y, g.box.h, room, length / 2);
    low = Math.max(low, a);
    high = Math.min(high, b);
  }
  return [low, high];
}

/** The closest a camera's zoom goes: the schema's least. */
const LEAST_ZOOM = 0.01;

/**
 * `leastMove` for tracks at more than one depth. Each group is seen through its own view (the camera's pan times its
 * factor, its zoom pulled toward 1 by it), so a pan that brings a far card in moves a near one further. The zoom
 * stays when one pan holds every group; otherwise it is the closest zoom at which one does. Then each axis pans the
 * shortest way into what every group allows. When nothing holds them all (a far track hardly answers the zoom), the
 * view pulls back all the way and sits between what the groups ask.
 */
function leastMoveByDepth(from: View, groups: readonly Held[], frame: Frame, margin: number): View {
  const slack = 1e-9;
  const holds = (zoom: number): boolean =>
    (["x", "y"] as const).every((axis) => {
      const [low, high] = allowed(groups, zoom, frame, margin, axis);
      return low <= high + slack;
    });
  let zoom = from.zoom;
  if (!holds(zoom)) {
    // Pulling back widens what every group allows, so the zooms that hold are all those under one value.
    let under = LEAST_ZOOM;
    let over = zoom;
    if (holds(under)) {
      for (let i = 0; i < 60; i++) {
        const mid = (under + over) / 2;
        if (holds(mid)) under = mid;
        else over = mid;
      }
    }
    // Rounded down, so the written zoom still holds them.
    zoom = Math.max(LEAST_ZOOM, Math.floor(under * 1000) / 1000);
  }
  const pan = (axis: "x" | "y"): number => {
    const [low, high] = allowed(groups, zoom, frame, margin, axis);
    if (low > high) return round((low + high) / 2);
    return round(Math.min(Math.max(from[axis], low), high));
  };
  return { x: pan("x"), y: pan("y"), zoom: round(zoom) };
}

/**
 * The keys a camera's `push` makes for `x`, `y` and `zoom`: one move per moment an element in `on` starts, from the
 * view as it was to the least move that holds everything so far. A value that never changes gets no keys.
 */
export function pushKeys(
  camera: PlacementMap[KindWith<"push">],
  push: PushSpec,
  items: ReadonlyMap<string, Placement>,
  tracks: readonly ResolvedTrack[],
  frame: Frame,
  manifest: AssetManifest,
  refs: RefGraph,
): readonly PushKey[] {
  const under = new Set(tracks.filter((t) => t.camera === camera.id).map((t) => t.id));
  // What the push names, from the reference graph: the ones that exist and the camera moves. The rest are its errors.
  const named = (prop: string): Placement[] =>
    (refs.from.get(camera.id) ?? [])
      .filter((e) => e.type === "push" && e.prop === prop && !e.broken)
      .flatMap((e) => items.get(e.to) ?? []);
  const on = named("push.on").sort((a, b) => a.range.start.compare(b.range.start));
  const keep = named("push.keep");

  const number = (field: "x" | "y" | "zoom", fallback: number): number => {
    const value: unknown = camera.props[field];
    return typeof value === "number" ? value : fallback;
  };
  let view: View = { x: number("x", 0), y: number("y", 0), zoom: number("zoom", 1) };
  const margin = push.margin ?? Math.min(frame.width, frame.height) / 20;

  // What must stay in view at a moment: the elements to keep, or everything the camera is showing then.
  const drawn = [...items.values()].filter((i) => i.track !== null && i.parent === i.track && under.has(i.track));
  const active = (i: Placement, t: number): boolean =>
    capabilitiesOf(i.kind).sequenceRole !== "between" &&
    i.range.start.isAtOrBefore(T(t).plus(T(1e-6))) &&
    T(t).isBefore(i.range.end);
  // How much of the camera's move reaches each track: 1 without a `depth`.
  const factors = new Map(tracks.map((t) => [t.id, depthFactor(t.depth)]));
  // What is held, as one box per depth: tracks of one depth move as one, so their boxes join.
  const heldAt = (t: number): readonly Held[] => {
    const boxes = [...(push.keep ? [...keep, ...on.filter((i) => active(i, t))] : drawn.filter((i) => active(i, t)))];
    const groups = new Map<number, DrawRect>();
    for (const i of boxes) {
      const factor = factors.get(i.track ?? "") ?? 1;
      const box = restBox(i, frame, manifest, items);
      const group = groups.get(factor);
      groups.set(factor, group ? union(group, box) : box);
    }
    return [...groups].map(([factor, box]) => ({ factor, box }));
  };

  const keys: PushKey[] = [];
  let free = 0;
  for (let i = 0; i < on.length; ) {
    const first = (on[i] as Placement).range.start;
    const start = S(first);
    // Elements that start together are one move.
    while (i < on.length && (on[i] as Placement).range.start.isAtOrBefore(first.plus(T(1e-6)))) i++;
    const held = heldAt(start);
    const only = held[0];
    if (!only) continue;
    // Everything at the camera's own depth is one box and the one view: the move as it always was.
    const next =
      held.length === 1 && only.factor === 1
        ? leastMove(view, only.box, frame, margin)
        : leastMoveByDepth(view, held, frame, margin);
    // A move begins when its element starts, or when the move before it ends.
    const at = round(Math.max(start, free));
    const end = round(at + push.duration);
    for (const field of ["x", "y", "zoom"] as const) {
      if (next[field] === view[field]) continue;
      // A move that follows another at once starts on the key the first one ended on.
      const last = keys.map((k) => k.field).lastIndexOf(field);
      if (last >= 0 && (keys[last] as PushKey).at === at) keys.splice(last, 1);
      keys.push({ field, at, value: view[field], easing: push.easing }, { field, at: end, value: next[field] });
    }
    if (next.x !== view.x || next.y !== view.y || next.zoom !== view.zoom) free = end;
    view = next;
  }
  return keys;
}

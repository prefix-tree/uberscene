import {
  blendFor,
  type CurveBlend,
  type CurveKey,
  capabilitiesOf,
  curveAt,
  isEmptyTime,
  isSequenceItem,
  keyPathOf,
  Time,
  tidySeconds,
} from "@uberscene/kit/schema";

import { parseTimeRef } from "../../manifest/timeref";
import { lookupAsset } from "../../manifest/types";
import type { Json } from "../../patches/types";
import { isKeyList } from "../../resolve/expand";
import type { Placement as ResolvedPlacement, ResolvedState } from "../../resolve/resolve";
import { endSeconds, S, secondsSinceStart, startSeconds, T } from "../../time";
import { carry, carryRemoval, carrySplit, carryTrim } from "../carry";
import {
  define,
  insertNode,
  isError,
  onElement,
  placementOf,
  rawNode,
  rawProp,
  readPath,
  requireElement,
  requireUnlocked,
  setProps,
  validateTarget,
  writePath,
} from "../handler-kit";
import type { ActionHandler, Handlers } from "../registry";
import {
  type Action,
  type ActionError,
  type ActionInput,
  invalid,
  type KeyJson,
  type NodeSpec,
  nodeSpecOf,
  ok,
} from "../types";
import { canonicalKeys } from "./effect";

const TIMING_PROPS = ["in", "out", "duration", "start", "offset"] as const;

function timingOf(state: ResolvedState, id: string): Record<string, Json | undefined> {
  const out: Record<string, Json | undefined> = {};
  for (const p of TIMING_PROPS) out[p] = rawProp(state, id, p);
  return out;
}

function restoreTiming(before: ResolvedState, id: string): ActionInput {
  return { type: "source/setProps", params: { id, props: timingOf(before, id) } };
}

function layoutOf(state: ResolvedState, item: ResolvedPlacement): "sequence" | "free" | "anchored" {
  if (typeof rawProp(state, item.id, "anchor") === "string") return "anchored";
  return state.tracks.find((t) => t.id === item.track)?.layout ?? "sequence";
}

function sourceLimit(state: ResolvedState, item: ResolvedPlacement): number {
  const asset = item.source ? lookupAsset(state.manifest, item.source.asset) : null;
  return asset && asset.kind !== "image" ? asset.duration : Number.POSITIVE_INFINITY;
}

/**
 * Trim one edge. For elements with a source, `value` is the new source in/out
 * (seconds or a transcript/shot reference). For everything else `value` is the
 * new timeline time of that edge.
 */
/**
 * A time the trim works out (an edge minus a start) without the noise floating point leaves: 6.267 - 3 is
 * 3.2670000000000003, which would be written into the file as it is. Not twelve significant digits: from 10 s up they
 * move a frame-exact time (10.0666… at 30 fps) past its frame's start, and the edit lands a frame late.
 */
const tidy = tidySeconds;

/** A millisecond, in ticks: two clips whose edges are this close on a free track meet at a cut. */
const CUT_SLACK = T(0.001);

/** An anchored element's offset after its start moves to `at` (seconds), worked out in ticks. */
function movedOffset(state: ResolvedState, item: ResolvedPlacement, at: number): number {
  return S(T(Number(rawProp(state, item.id, "offset") ?? 0)).plus(T(at).minus(item.range.start)));
}

type TrimType = "clip/trim" | "clip/rippleTrim";

function trimProps(
  a: Action<TrimType>,
  state: ResolvedState,
  item: ResolvedPlacement,
): Record<string, Json | undefined> {
  const { edge, value } = a.params;
  const layout = layoutOf(state, item);
  const moveStart = layout === "free" && a.type === "clip/trim";
  if (capabilitiesOf(item.kind).trimSource && item.source) {
    if (edge === "out") return { out: value, duration: undefined };

    const props: Record<string, Json | undefined> = { in: value };
    if (rawProp(state, item.id, "duration") !== undefined) {
      props.out = item.source.out;
      props.duration = undefined;
    }
    if (moveStart || layout === "anchored") {
      const delta = typeof value === "number" ? T(S(T(value).minus(T(item.source.in))) / item.source.speed) : Time.ZERO;
      if (moveStart) props.start = S(item.range.start.plus(delta));
      else props.offset = S(T(Number(rawProp(state, item.id, "offset") ?? 0)).plus(delta));
    }
    return props;
  }

  const at = T(value as number);
  if (edge === "out") return { duration: S(at.minus(item.range.start)) };

  const delta = at.minus(item.range.start);
  const props: Record<string, Json | undefined> = { duration: S(item.range.duration.minus(delta)) };
  if (moveStart) props.start = value;
  if (layout === "anchored") props.offset = S(T(Number(rawProp(state, item.id, "offset") ?? 0)).plus(delta));
  return props;
}

function trimHandler<T extends TrimType>(type: T): ActionHandler<T> {
  const ripple = type === "clip/rippleTrim";
  return define(
    carry<T>(
      {
        type,
        targets: onElement({
          when: (item) => capabilitiesOf(item.kind).timed && capabilitiesOf(item.kind).sequenceRole !== "between",
        }),
        validate: (a, state) => {
          const base = validateTarget(
            state,
            a.params.id,
            ripple ? [] : a.params.edge === "in" ? ["in", "start", "offset"] : ["out", "duration"],
          );
          if (!base.valid) return base;
          const item = state.items.get(a.params.id)!;
          const caps = capabilitiesOf(item.kind);
          const errors: ActionError[] = [];
          if (!caps.timed || caps.sequenceRole === "between")
            errors.push({ code: "INVALID_PARAMS", message: `<${item.kind}> cannot be trimmed` });
          const parsed = parseTimeRef(a.params.value);
          if (parsed.kind === "invalid") errors.push({ code: "INVALID_PARAMS", message: parsed.reason, path: "value" });
          if ((!caps.trimSource || (ripple && !item.source)) && typeof a.params.value !== "number")
            errors.push({ code: "INVALID_PARAMS", message: "only source clips take references", path: "value" });
          if (caps.trimSource && item.source && typeof a.params.value === "number") {
            const v = a.params.value;
            if (a.params.edge === "out" && (v <= item.source.in || v > sourceLimit(state, item) + 0.05))
              errors.push({
                code: "OUT_OF_BOUNDS",
                message: `out must be within (${item.source.in}, ${sourceLimit(state, item)}]`,
              });
            if (a.params.edge === "in" && (v < 0 || v >= item.source.out))
              errors.push({ code: "OUT_OF_BOUNDS", message: `in must be within [0, ${item.source.out})` });
          }
          if (!caps.trimSource && typeof a.params.value === "number") {
            const v = a.params.value;
            if (a.params.edge === "out" && T(v).isAtOrBefore(item.range.start))
              errors.push({ code: "INVALID_TIME_RANGE", message: "the out edge must stay after the start" });
            if (a.params.edge === "in" && (T(v).isAtOrAfter(item.range.end) || v < 0))
              errors.push({ code: "INVALID_TIME_RANGE", message: "the in edge must stay before the end" });
            if (a.params.edge === "in" && layoutOf(state, item) === "sequence")
              errors.push({
                code: "UNSUPPORTED_ON_LAYOUT",
                message: "an element without a source cannot move its start inside a sequence",
              });
          }
          if (errors.length > 0 || !ripple) return invalid(...errors);
          errors.push(...validateTarget(state, item.id, Object.keys(trimProps(a, state, item))).errors);
          for (const later of rippleTrimFollowers(state, item)) {
            errors.push(...validateTarget(state, later.id, ["start"]).errors);
          }
          return invalid(...errors);
        },
        apply: (a, log, ctx) => {
          const state = ctx.before;
          const item = state.items.get(a.params.id)!;
          setProps(log, item.id, trimProps(a, state, item));
          if (!ripple) return;

          const later = rippleTrimFollowers(state, item);
          if (later.length === 0) return;
          const after = ctx.current().items.get(item.id);
          if (!after) return;
          const delta = after.range.duration.minus(item.range.duration);
          if (delta.equals(Time.ZERO)) return;
          for (const follower of later) setProps(log, follower.id, { start: S(follower.range.start.plus(delta)) });
        },
        invert: (a, before) => {
          const id = a.params.id;
          if (!ripple) return restoreTiming(before, id);
          const item = before.items.get(id)!;
          const props = Object.fromEntries(
            Object.keys(trimProps(a, before, item)).map((prop) => [prop, rawProp(before, id, prop)]),
          );
          const restore: ActionInput<"source/setProps"> = { type: "source/setProps", params: { id, props } };
          const later = rippleTrimFollowers(before, item);
          if (later.length === 0) return restore;
          return [
            restore,
            ...later.map(
              (item): ActionInput<"source/setProp"> => ({
                type: "source/setProp",
                params: { id: item.id, prop: "start", value: rawProp(before, item.id, "start") },
              }),
            ),
          ];
        },
        fold: () => [],
      },
      (a, before) => carryTrim(a.params.id, before),
    ),
  );
}

function neighbours(
  state: ResolvedState,
  item: ResolvedPlacement,
): { prev: ResolvedPlacement | null; next: ResolvedPlacement | null } {
  const node = rawNode(state, item.id);
  const parent = node?.parent ? rawNode(state, node.parent) : undefined;
  if (!node || !parent) return { prev: null, next: null };
  const siblings = parent.children.filter(
    (c) => capabilitiesOf(c.kind).sequenceRole !== "between" && typeof c.props.anchor !== "string",
  );
  const i = siblings.findIndex((c) => c.id === item.id);
  const prev = i > 0 ? (state.items.get((siblings[i - 1] as { id: string }).id) ?? null) : null;
  const next =
    i >= 0 && i < siblings.length - 1 ? (state.items.get((siblings[i + 1] as { id: string }).id) ?? null) : null;
  return { prev, next };
}

function suffixId(id: string, suffix: string): string {
  return `${id}_${suffix}`;
}

interface SplitPlan {
  /** The children the second half starts with (masks), renamed. */
  readonly right: NodeSpec[];
  /** The first half's props that change: its key lists end at the cut, its holds after it go. */
  readonly leftProps: Record<string, Json | undefined>;
  /** The second half's key lists and holds, shifted to its own time. */
  readonly rightProps: Record<string, Json | undefined>;
}

/**
 * The value of a curve at `rel`, as the player draws it: the kit's `curveAt`, with numbers rounded to six places so a
 * key written at the cut reads back as written.
 */
function curveValue(keys: readonly CurveKey[], rel: number, blend: CurveBlend = "number"): unknown {
  const v = curveAt(keys, rel, undefined, blend);
  if (typeof v === "number") return round(v);
  return Array.isArray(v) && v.every((x) => typeof x === "number") ? v.map(round) : v;
}

const round = tidySeconds;

/** The dotted paths of every key list in an element's props: inside `transform`, `box`, an effect, or at the top. */
function keyPathsOf(value: unknown, path = ""): string[] {
  if (isKeyList(value)) return [path];
  if (Array.isArray(value)) return value.flatMap((v, i) => keyPathsOf(v, path ? `${path}.${i}` : String(i)));
  if (value && typeof value === "object")
    return Object.entries(value).flatMap(([k, v]) => keyPathsOf(v, path ? `${path}.${k}` : k));
  return [];
}

/**
 * One curve cut at `atRel`: the first half keeps the keys before the cut and, when it lost some, ends on the value at
 * the cut; the second starts with the keys at or after it, shifted, and a key at 0 with the value there when the cut
 * fell mid-curve, easing on as the cut segment did.
 */
function splitKeys(
  keys: readonly KeyJson[],
  atRel: number,
  blend: CurveBlend = "number",
): { left: KeyJson[]; right: KeyJson[] } {
  const sorted = [...keys].sort((a, b) => a.at - b.at);
  const curve: CurveKey[] = sorted.map((k) => ({ at: k.at, value: k.value, easing: k.easing as never }));
  const before = sorted.filter((k) => k.at < atRel);
  const after = sorted.filter((k) => k.at >= atRel);
  const value = curveValue(curve, atRel, blend) as Json;
  const left = [...before];
  if (after.length > 0) left.push({ at: round(atRel), value });
  const right = after.map((k) => ({ ...k, at: round(k.at - atRel) }));
  if (before.length > 0 && !after.some((k) => k.at === atRel)) {
    const leaving = before[before.length - 1]?.easing;
    right.unshift({ at: 0, value, ...(after.length > 0 && leaving !== undefined ? { easing: leaving } : {}) });
  }
  return { left, right };
}

/**
 * Splits an element's keys, holds and children at `atRel` seconds into it. Each key list is cut as `splitKeys` says.
 * Holds starting at or after the cut move to the second half; masks are on both halves.
 */
function splitAt(node: NodeSpec, atRel: number, taken: Set<string>): SplitPlan {
  const unique = (id: string): string => {
    let candidate = id;
    for (let n = 2; taken.has(candidate); n++) candidate = `${id}${n}`;
    taken.add(candidate);
    return candidate;
  };
  const right = (node.children ?? []).map((child) => {
    const id = unique(suffixId(child.id, "b"));
    return { ...child, id, props: { ...child.props, id } };
  });
  const props = node.props as Record<string, unknown>;
  let leftAll: Record<string, unknown> = { ...props };
  let rightAll: Record<string, unknown> = { ...props };
  const touched = new Set<string>();
  for (const path of keyPathsOf(props)) {
    // A shape's colours and points cut at the colour or the shape drawn there (under a generator, at its base's path).
    const property = keyPathOf(node.kind, path.replace(/\.(base|keys)$/, ""))?.property;
    const { left, right: r } = splitKeys(readPath(props, path) as unknown as KeyJson[], atRel, blendFor(property));
    const l = writePath(leftAll, path, canonicalKeys(left));
    leftAll = { ...leftAll, [l.prop]: l.value };
    const w = writePath(rightAll, path, canonicalKeys(r));
    rightAll = { ...rightAll, [w.prop]: w.value };
    touched.add(l.prop);
  }
  if (Array.isArray(props.freezes)) {
    const holds = props.freezes as { start: number; duration: number; source: number }[];
    const stay = holds.filter((h) => h.start < atRel);
    const moved = holds.filter((h) => h.start >= atRel).map((h) => ({ ...h, start: round(h.start - atRel) }));
    leftAll.freezes = stay.length > 0 ? stay : undefined;
    rightAll.freezes = moved.length > 0 ? moved : undefined;
    touched.add("freezes");
  }
  const pick = (all: Record<string, unknown>) =>
    Object.fromEntries([...touched].map((k) => [k, all[k] as Json | undefined]));
  return { right, leftProps: pick(leftAll), rightProps: pick(rightAll) };
}

function siblingBefore(state: ResolvedState, id: string): string | null {
  const node = rawNode(state, id);
  const parent = node?.parent ? rawNode(state, node.parent) : undefined;
  if (!node || !parent) return null;
  const i = parent.children.findIndex((c) => c.id === id);
  return i > 0 ? (parent.children[i - 1] as { id: string }).id : null;
}

function laterOnTrack(state: ResolvedState, item: ResolvedPlacement): ResolvedPlacement[] {
  const track = state.tracks.find((t) => t.id === item.track);
  if (!track) return [];
  return track.items
    .map((id) => state.items.get(id))
    .filter(
      (i): i is ResolvedPlacement =>
        Boolean(i) &&
        i!.id !== item.id &&
        i!.range.start.isAtOrAfter(item.range.end.minus(T(1e-6))) &&
        typeof rawProp(state, i!.id, "start") === "number",
    );
}

function rippleTrimFollowers(state: ResolvedState, item: ResolvedPlacement): ResolvedPlacement[] {
  return layoutOf(state, item) === "free" ? laterOnTrack(state, item) : [];
}

/** Whether the node with this id holds empty time in its sequence: a gap. */
function isEmptyTimeNode(state: Parameters<typeof rawNode>[0], id: string): boolean {
  const node = rawNode(state, id);
  return node !== undefined && isEmptyTime(node.kind);
}

export { restoreTiming };

export const clipTimingHandlers = {
  "clip/trim": trimHandler("clip/trim"),
  "clip/rippleTrim": trimHandler("clip/rippleTrim"),
  "clip/trimToPlayhead": define({
    type: "clip/trimToPlayhead",
    // A timed element with a length of its own: what it writes (`duration`, or a source's `in` and `out`, which every
    // kind with a source has beside it). Unlike clip/trim, a transition keeps it: its length is its own.
    targets: onElement({ props: ["duration"], when: (item) => capabilitiesOf(item.kind).timed }),
    validate: (a, state) => {
      const base = validateTarget(state, a.params.id, ["in", "out", "duration"]);
      if (!base.valid) return base;
      const item = state.items.get(a.params.id)!;
      if (!T(a.params.at).isAfter(item.range.start) || !T(a.params.at).isBefore(item.range.end))
        return invalid({ code: "OUT_OF_BOUNDS", message: "playhead must be inside the element" });
      return ok;
    },
    apply: (a, log, ctx) => {
      const item = ctx.before.items.get(a.params.id)!;
      const state = ctx.before;
      const layout = layoutOf(state, item);
      if (item.source) {
        const sourceAt = item.source.in + secondsSinceStart(item, a.params.at) * item.source.speed;
        if (a.params.edge === "out") setProps(log, item.id, { out: sourceAt, duration: undefined });
        else {
          const props: Record<string, Json | undefined> = { in: sourceAt };
          if (rawProp(state, item.id, "duration") !== undefined) {
            props.out = item.source.out;
            props.duration = undefined;
          }
          if (layout === "free") props.start = a.params.at;
          if (layout === "anchored") props.offset = movedOffset(state, item, a.params.at);
          setProps(log, item.id, props);
        }
      } else if (a.params.edge === "out") {
        setProps(log, item.id, { duration: S(T(a.params.at).minus(item.range.start)) });
      } else {
        const props: Record<string, Json | undefined> = { duration: S(item.range.end.minus(T(a.params.at))) };
        if (layout === "free") props.start = a.params.at;
        if (layout === "anchored") props.offset = movedOffset(state, item, a.params.at);
        setProps(log, item.id, props);
      }
    },
    invert: (a, before) => restoreTiming(before, a.params.id),
    fold: () => [],
  }),
  "clip/restoreTiming": define({
    type: "clip/restoreTiming",
    validate: (a, state) =>
      validateTarget(
        state,
        a.params.id,
        TIMING_PROPS.filter((p) => p in a.params),
      ),
    apply: (a, log) => {
      const props: Record<string, Json | undefined> = {};
      for (const p of TIMING_PROPS) if (p in a.params) props[p] = (a.params as Record<string, Json | undefined>)[p];
      setProps(log, a.params.id, props);
    },
    invert: (a, before) => restoreTiming(before, a.params.id),
    fold: () => [],
  }),
  /** Move the source window without moving the element. */
  "clip/slip": define({
    type: "clip/slip",
    targets: onElement({ when: (item) => item.source !== undefined }),
    validate: (a, state) => {
      const base = validateTarget(state, a.params.id, ["in", "out"]);
      if (!base.valid) return base;
      const item = state.items.get(a.params.id)!;
      if (!item.source) return invalid({ code: "INVALID_PARAMS", message: "only source clips slip" });
      const newIn = item.source.in + a.params.delta * item.source.speed;
      const newOut = item.source.out + a.params.delta * item.source.speed;
      if (newIn < 0 || newOut > sourceLimit(state, item) + 0.05)
        return invalid({ code: "OUT_OF_BOUNDS", message: "slip runs past the source" });
      return ok;
    },
    apply: (a, log, ctx) => {
      const item = ctx.before.items.get(a.params.id)!;
      const s = item.source!;
      setProps(log, item.id, {
        in: s.in + a.params.delta * s.speed,
        out: s.out + a.params.delta * s.speed,
        duration: undefined,
      });
    },
    invert: (a, before) => restoreTiming(before, a.params.id),
    fold: () => [],
  }),
  /** The clip keeps its content and moves by delta; the previous clip's tail and the next clip's head absorb it. */
  "clip/slide": define({
    type: "clip/slide",
    targets: onElement({
      when: (item, state) => {
        const { prev, next } = neighbours(state, item);
        return prev?.source !== undefined && next?.source !== undefined;
      },
    }),
    validate: (a, state) => {
      const base = validateTarget(state, a.params.id, []);
      if (!base.valid) return base;
      const item = state.items.get(a.params.id)!;
      const { prev, next } = neighbours(state, item);
      if (!prev?.source || !next?.source)
        return invalid({ code: "NOT_ADJACENT", message: "slide needs source clips on both sides" });
      const d = a.params.delta;
      if (!prev.range.duration.plus(T(d)).isAfter(Time.ZERO) || !next.range.duration.minus(T(d)).isAfter(Time.ZERO))
        return invalid({ code: "OUT_OF_BOUNDS", message: "slide would collapse a neighbour" });
      if (prev.source.out + d * prev.source.speed > sourceLimit(state, prev) + 0.05)
        return invalid({ code: "INSUFFICIENT_HANDLES", message: "previous clip has no handle" });
      if (next.source.in + d * next.source.speed < 0)
        return invalid({ code: "INSUFFICIENT_HANDLES", message: "next clip has no handle" });
      return ok;
    },
    apply: (a, log, ctx) => {
      const state = ctx.before;
      const item = state.items.get(a.params.id)!;
      const { prev, next } = neighbours(state, item);
      const d = a.params.delta;
      const ps = prev!.source!;
      const ns = next!.source!;
      setProps(log, prev!.id, { out: ps.out + d * ps.speed, duration: undefined });
      setProps(log, next!.id, {
        in: ns.in + d * ns.speed,
        duration: undefined,
        ...(layoutOf(state, next!) === "free" ? { start: S(next!.range.start.plus(T(d))) } : {}),
      });
      if (layoutOf(state, item) === "free") setProps(log, item.id, { start: S(item.range.start.plus(T(d))) });
    },
    invert: (a, before) => {
      const item = before.items.get(a.params.id)!;
      const { prev, next } = neighbours(before, item);
      return [restoreTiming(before, item.id), restoreTiming(before, prev!.id), restoreTiming(before, next!.id)];
    },
    fold: () => [],
  }),
  /** Move the cut between two adjacent source clips; the sequence length does not change. */
  "clip/roll": define({
    type: "clip/roll",
    targets: onElement({
      param: "leftId",
      // A cut to roll: the clip after it, on a sequence, or one that starts where it ends, on a free track.
      when: (item, state) =>
        item.source !== undefined &&
        (layoutOf(state, item) === "sequence"
          ? neighbours(state, item).next?.source !== undefined
          : [...state.items.values()].some(
              (p) =>
                p.track === item.track &&
                p.source !== undefined &&
                item.range.end.minus(p.range.start).abs().isAtOrBefore(CUT_SLACK),
            )),
    }),
    validate: (a, state) => {
      const left = requireElement(state, a.params.leftId, "leftId");
      const right = requireElement(state, a.params.rightId, "rightId");
      if (isError(left)) return invalid(left);
      if (isError(right)) return invalid(right);
      const locked = requireUnlocked(state, left) ?? requireUnlocked(state, right);
      if (locked) return invalid(locked);
      if (!left.source || !right.source)
        return invalid({ code: "INVALID_PARAMS", message: "roll needs two source clips" });
      const adjacent =
        layoutOf(state, left) === "sequence"
          ? neighbours(state, left).next?.id === right.id
          : left.range.end.minus(right.range.start).abs().isAtOrBefore(CUT_SLACK);
      if (!adjacent) return invalid({ code: "NOT_ADJACENT", message: "clips must meet at a cut" });
      const d = a.params.delta;
      if (!left.range.duration.plus(T(d)).isAfter(Time.ZERO) || !right.range.duration.minus(T(d)).isAfter(Time.ZERO))
        return invalid({ code: "OUT_OF_BOUNDS", message: "roll would collapse a clip" });
      if (
        left.source.out + d * left.source.speed > sourceLimit(state, left) + 0.05 ||
        right.source.in + d * right.source.speed < 0
      )
        return invalid({ code: "INSUFFICIENT_HANDLES", message: "not enough handle" });
      return ok;
    },
    apply: (a, log, ctx) => {
      const state = ctx.before;
      const left = state.items.get(a.params.leftId)!;
      const right = state.items.get(a.params.rightId)!;
      const d = a.params.delta;
      setProps(log, left.id, { out: left.source!.out + d * left.source!.speed, duration: undefined });
      setProps(log, right.id, {
        in: right.source!.in + d * right.source!.speed,
        duration: undefined,
        ...(layoutOf(state, right) === "free" ? { start: S(right.range.start.plus(T(d))) } : {}),
      });
    },
    invert: (a, before) => [restoreTiming(before, a.params.leftId), restoreTiming(before, a.params.rightId)],
    fold: () => [],
  }),
  /** Replace one element by two at a timeline time strictly inside it. */
  "clip/split": define(
    carry(
      {
        type: "clip/split",
        targets: onElement({
          when: (item) => capabilitiesOf(item.kind).timed && isSequenceItem(item.kind),
        }),
        validate: (a, state) => {
          const base = validateTarget(state, a.params.id, ["in", "out", "duration"]);
          if (!base.valid) return base;
          const item = state.items.get(a.params.id)!;
          if (state.tree.byId.has(a.params.newId))
            return invalid({ code: "DUPLICATE_ID", message: `"${a.params.newId}" exists` });
          if (!capabilitiesOf(item.kind).timed || !isSequenceItem(item.kind))
            return invalid({ code: "INVALID_PARAMS", message: `<${item.kind}> cannot be split` });
          // At least a frame on each side: a sliver shorter than a frame draws nothing and only clutters the file.
          const frame = Time.frames(1, state.composition.rate);
          const at = T(a.params.at);
          if (at.isBefore(item.range.start.plus(frame)) || at.isAfter(item.range.end.minus(frame)))
            return invalid({
              code: "OUT_OF_BOUNDS",
              message: "a split must leave at least one frame on each side of it",
            });
          return ok;
        },
        apply: (a, log, ctx) => {
          const state = ctx.before;
          const item = state.items.get(a.params.id)!;
          const node = rawNode(state, item.id)!;
          const spec = nodeSpecOf(node);
          // In ticks: 0.6 - 0.5 is 0.09999999999999998, and a key or a freeze at 0.1 would land on the wrong side.
          const into = T(a.params.at).minus(item.range.start);
          const atRel = S(into);
          const layout = layoutOf(state, item);
          const taken = new Set<string>([...state.tree.byId.keys(), a.params.newId]);
          const split = splitAt(spec, atRel, taken);
          const right = split.right;
          const rightProps: Record<string, Json | undefined> = {
            ...spec.props,
            ...split.rightProps,
            id: a.params.newId,
          };
          const leftProps: Record<string, Json | undefined> = { ...split.leftProps };
          // Each value written is tidied as a trim's are: a split at 11.3 writes out={22.56}, not 22.560000000000002.
          if (item.source) {
            const boundary = tidy(item.source.in + atRel * item.source.speed);
            leftProps.out = boundary;
            leftProps.duration = undefined;
            rightProps.in = boundary;
            rightProps.out = item.source.out;
            delete rightProps.duration;
          } else {
            leftProps.duration = atRel;
            rightProps.duration = S(item.range.duration.minus(into));
          }
          if (layout === "free") rightProps.start = tidy(a.params.at);
          if (layout === "anchored") rightProps.offset = movedOffset(state, item, a.params.at);
          setProps(log, item.id, leftProps);
          const cleaned = Object.fromEntries(Object.entries(rightProps).filter(([, v]) => v !== undefined));
          insertNode(log, node.parent as string, item.id, {
            ...spec,
            id: a.params.newId,
            props: cleaned,
            children: right,
          });
        },
        invert: (a, before) => ({
          type: "clip/merge",
          params: { id: a.params.id, rightId: a.params.newId, original: nodeSpecOf(rawNode(before, a.params.id)!) },
        }),
        fold: () => [],
      },
      (a, before) => carrySplit(a.params.id, a.params.newId, before),
    ),
  ),
  "clip/merge": define({
    type: "clip/merge",
    validate: (a, state) => {
      const base = validateTarget(state, a.params.id, []);
      if (!base.valid) return base;
      return state.items.has(a.params.rightId)
        ? ok
        : invalid({ code: "ELEMENT_NOT_FOUND", message: `"${a.params.rightId}" does not exist` });
    },
    apply: (a, log, ctx) => {
      const node = rawNode(ctx.before, a.params.id)!;
      log.append({ op: "remove", id: a.params.rightId });
      log.append({ op: "remove", id: a.params.id });
      insertNode(
        log,
        node.parent as string,
        placementOf(ctx.before, a.params.id) && siblingBefore(ctx.before, a.params.id),
        a.params.original,
      );
    },
    invert: (a, before) => {
      const left = before.items.get(a.params.id)!;
      return {
        type: "clip/split",
        params: { id: a.params.id, at: endSeconds(left), newId: a.params.rightId },
      };
    },
    fold: () => [],
  }),
  /** Free layout: delete and pull later items on the track left by the deleted length. Sequence: plain remove. */
  "clip/rippleDelete": define(
    carry(
      {
        type: "clip/rippleDelete",
        targets: onElement(),
        validate: (a, state) => validateTarget(state, a.params.id, []),
        apply: (a, log, ctx) => {
          const state = ctx.before;
          const item = state.items.get(a.params.id)!;
          log.append({ op: "remove", id: item.id });
          if (layoutOf(state, item) !== "free") return;
          for (const later of laterOnTrack(state, item))
            setProps(log, later.id, { start: S(later.range.start.minus(item.range.duration)) });
        },
        invert: (a, before) => {
          const item = before.items.get(a.params.id)!;
          const node = rawNode(before, item.id)!;
          const affected =
            layoutOf(before, item) === "free"
              ? laterOnTrack(before, item).map((l) => ({ id: l.id, start: startSeconds(l) }))
              : [];
          return {
            type: "clip/rippleRestore",
            params: {
              id: item.id,
              node: nodeSpecOf(node),
              trackId: node.parent as string,
              place: placementOf(before, item.id),
              after: siblingBefore(before, item.id),
              affected,
            },
          };
        },
        fold: () => [],
      },
      (a, before) => carryRemoval(a.params.id, before),
    ),
  ),
  "clip/rippleRestore": define({
    type: "clip/rippleRestore",
    validate: (a, state) =>
      state.tree.byId.has(a.params.id) ? invalid({ code: "DUPLICATE_ID", message: `"${a.params.id}" exists` }) : ok,
    apply: (a, log) => {
      const after =
        a.params.after !== undefined ? a.params.after : "after" in a.params.place ? a.params.place.after : null;
      insertNode(log, a.params.trackId, after, a.params.node);
      for (const p of a.params.affected) setProps(log, p.id, { start: p.start });
    },
    invert: (a) => ({ type: "clip/rippleDelete", params: { id: a.params.id } }),
    fold: () => [],
  }),
  /** Free layout: shift this element and every later one left until it meets the previous element. Sequence: remove the Gap before it. */
  "clip/closeGapBefore": define({
    type: "clip/closeGapBefore",
    targets: onElement({
      when: (item, state) => {
        const layout = layoutOf(state, item);
        if (layout === "anchored") return false;
        if (layout !== "sequence") return true;
        const before = siblingBefore(state, item.id);
        return before !== null && isEmptyTimeNode(state, before);
      },
    }),
    validate: (a, state) => {
      const base = validateTarget(state, a.params.id, []);
      if (!base.valid) return base;
      const item = state.items.get(a.params.id)!;
      const layout = layoutOf(state, item);
      if (layout === "anchored")
        return invalid({ code: "UNSUPPORTED_ON_LAYOUT", message: "anchored elements have no gap" });
      if (layout === "sequence") {
        const before = siblingBefore(state, item.id);
        return before && isEmptyTimeNode(state, before)
          ? ok
          : invalid({ code: "INVALID_PARAMS", message: "no gap before this element" });
      }
      return ok;
    },
    apply: (a, log, ctx) => {
      const state = ctx.before;
      const item = state.items.get(a.params.id)!;
      if (layoutOf(state, item) === "sequence") {
        log.append({ op: "remove", id: siblingBefore(state, item.id) as string });
        return;
      }
      const track = state.tracks.find((t) => t.id === item.track)!;
      const prevEnd = Time.max(
        Time.ZERO,
        ...track.items
          .map((id) => state.items.get(id))
          .filter(
            (i) =>
              i &&
              i.id !== item.id &&
              i.range.end.isAtOrBefore(item.range.start.plus(T(1e-6))) &&
              capabilitiesOf(i.kind).sequenceRole !== "between",
          )
          .map((i) => i!.range.end),
      );
      const shift = item.range.start.minus(prevEnd);
      if (!shift.isAfter(Time.ZERO)) return;
      setProps(log, item.id, { start: S(prevEnd) });
      for (const later of laterOnTrack(state, item))
        setProps(log, later.id, { start: S(later.range.start.minus(shift)) });
    },
    invert: (a, before) => {
      const item = before.items.get(a.params.id)!;
      if (layoutOf(before, item) === "sequence") {
        const gapId = siblingBefore(before, item.id) as string;
        const gap = rawNode(before, gapId)!;
        return {
          type: "element/restore",
          params: {
            id: gapId,
            node: nodeSpecOf(gap),
            trackId: gap.parent as string,
            place: { after: siblingBefore(before, gapId) },
          },
        };
      }
      const positions = [item, ...laterOnTrack(before, item)].map((i) => ({ id: i.id, start: startSeconds(i) }));
      return { type: "track/restorePositions", params: { trackId: item.track as string, positions } };
    },
    fold: () => [],
  }),
} satisfies Handlers;

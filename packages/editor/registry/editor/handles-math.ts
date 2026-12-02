import { BOX_ORIGIN_POINT, type BoxOrigin, kindTakes } from "@uberscene/kit/schema";
import { type ActionInput, affordances, type ResolvedState } from "@uberscene/sdk";

import { keyTime, type Lane, lanesOf, readPath, valueAt } from "./keys";

// The arithmetic of the handles drawn over the picture, kept apart from React so it can be tested: where a pointer is in
// the composition, what a drag means in the element's own numbers, and the edit that writes it.

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A 2D affine matrix in the CSS `matrix(a, b, c, d, e, f)` convention. */
export interface Matrix {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly e: number;
  readonly f: number;
}

/** Where an overlay is drawn, as `overlayPlacement` in `@uberscene/player/engine` gives it. */
export interface Placed {
  readonly rect: { readonly w: number; readonly h: number };
  readonly matrix: Matrix;
  readonly view: Matrix;
  readonly frame: { readonly width: number; readonly height: number };
}

/** A value a drag changes: where it is written on the element, what it was, and what it becomes. */
export interface Write {
  readonly path: "box.x" | "box.y" | "transform.scale.x" | "transform.scale.y" | "transform.rotation";
  readonly from: number;
  readonly to: number;
}

/** What a drag on the handles can change on an element, its locks and keys considered. */
export interface Grips {
  readonly move: boolean;
  readonly scale: boolean;
  readonly rotate: boolean;
}

const IDENTITY: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

export function multiply(m: Matrix, n: Matrix): Matrix {
  return {
    a: m.a * n.a + m.c * n.b,
    b: m.b * n.a + m.d * n.b,
    c: m.a * n.c + m.c * n.d,
    d: m.b * n.c + m.d * n.d,
    e: m.a * n.e + m.c * n.f + m.e,
    f: m.b * n.e + m.d * n.f + m.f,
  };
}

const translate = (x: number, y: number): Matrix => ({ ...IDENTITY, e: x, f: y });
const scaling = (x: number, y: number): Matrix => ({ ...IDENTITY, a: x, d: y });
function rotation(deg: number): Matrix {
  const r = (deg * Math.PI) / 180;
  return { a: Math.cos(r), b: Math.sin(r), c: -Math.sin(r), d: Math.cos(r), e: 0, f: 0 };
}

/** A point through a matrix. */
export const apply = (m: Matrix, p: Point): Point => ({
  x: m.a * p.x + m.c * p.y + m.e,
  y: m.b * p.x + m.d * p.y + m.f,
});

/** The matrix that undoes `m`, or null when it flattens the plane (a scale of 0). */
export function invert(m: Matrix): Matrix | null {
  const det = m.a * m.d - m.b * m.c;
  if (Math.abs(det) < 1e-12) return null;
  return {
    a: m.d / det,
    b: -m.b / det,
    c: -m.c / det,
    d: m.a / det,
    e: (m.c * m.f - m.d * m.e) / det,
    f: (m.b * m.e - m.a * m.f) / det,
  };
}

/**
 * A pointer at (`clientX`, `clientY`) in composition pixels, over a picture whose box on the page is `layer`: the
 * player draws its composition scaled to the box's width.
 */
export function compositionPoint(
  clientX: number,
  clientY: number,
  layer: { readonly left: number; readonly top: number; readonly width: number },
  compositionWidth: number,
): Point {
  const scale = layer.width / compositionWidth || 1;
  return { x: (clientX - layer.left) / scale, y: (clientY - layer.top) / scale };
}

/**
 * A move of (dx, dy) composition pixels in the numbers of an element under a camera or what it follows: their zoom,
 * scale and turn undone (the inverse of the view's 2×2 part).
 */
export function throughView(view: Matrix, dx: number, dy: number): Point {
  const det = view.a * view.d - view.b * view.c;
  if (Math.abs(det) < 1e-9) return { x: dx, y: dy };
  return { x: (view.d * dx - view.c * dy) / det, y: (view.a * dy - view.b * dx) / det };
}

/** A rectangle: in the element's own pixels (before its transform), or in the composition's. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * The corners of a rectangle of the element's own pixels on screen, clockwise from its top left, in composition
 * pixels: its whole box by default, or the part of it its content draws in (`contentRect`).
 */
export function cornersOf(
  p: Placed,
  matrix: Matrix = p.matrix,
  r: Rect = { x: 0, y: 0, w: p.rect.w, h: p.rect.h },
): readonly [Point, Point, Point, Point] {
  return [
    apply(matrix, { x: r.x, y: r.y }),
    apply(matrix, { x: r.x + r.w, y: r.y }),
    apply(matrix, { x: r.x + r.w, y: r.y + r.h }),
    apply(matrix, { x: r.x, y: r.y + r.h }),
  ];
}

/**
 * The rectangle of the element's own pixels its content is drawn in, from the boxes the page measures around it
 * (`drawn`, upright, in composition pixels, as `getClientRects` gives them after the element's turn and scale): each
 * turned back through `matrix` and joined. An upright box of a turned rectangle is wider than it; its own width and
 * height are solved from it, which cannot be done near a turn of 45°, where the upright box's corners are taken back
 * instead (a little larger). Null when nothing was measured.
 */
export function contentRect(drawn: readonly Rect[], matrix: Matrix): Rect | null {
  const inv = invert(matrix);
  if (!inv) return null;
  const A = Math.abs(matrix.a),
    B = Math.abs(matrix.b),
    C = Math.abs(matrix.c),
    D = Math.abs(matrix.d);
  const det = A * D - B * C;
  const solvable = Math.abs(det) > 0.2 * (A * D + B * C);
  let x0 = Number.POSITIVE_INFINITY,
    y0 = Number.POSITIVE_INFINITY,
    x1 = Number.NEGATIVE_INFINITY,
    y1 = Number.NEGATIVE_INFINITY;
  const take = (p: Point) => {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  };
  for (const r of drawn) {
    if (!(r.w > 0 && r.h > 0)) continue;
    if (solvable) {
      // W = A·w + C·h and H = B·w + D·h for a rectangle w × h of its own pixels.
      const w = Math.max(0, (D * r.w - C * r.h) / det),
        h = Math.max(0, (A * r.h - B * r.w) / det);
      const c = apply(inv, { x: r.x + r.w / 2, y: r.y + r.h / 2 });
      take({ x: c.x - w / 2, y: c.y - h / 2 });
      take({ x: c.x + w / 2, y: c.y + h / 2 });
    } else
      for (const q of [
        { x: r.x, y: r.y },
        { x: r.x + r.w, y: r.y },
        { x: r.x, y: r.y + r.h },
        { x: r.x + r.w, y: r.y + r.h },
      ])
        take(apply(inv, q));
  }
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** The anchor (fractions of the box, as `transform.anchor`) in the element's own pixels. */
export const anchorOf = (p: Placed, anchor: Point): Point => ({ x: anchor.x * p.rect.w, y: anchor.y * p.rect.h });

/** Rounded for a file: whole pixels for a place, thousandths for a scale, hundredths of a degree for a turn. */
const round = (v: number, places: number): number => {
  const k = 10 ** places;
  return Math.round(v * k) / k + 0;
};

/**
 * Where a box axis stands now, in the numbers `box.x` or `box.y` write, when nothing writes it: the box is centred
 * on that axis, so its `origin` point sits half the frame plus that point's offset from the box's centre.
 */
export function placedAxis(frame: number, area: number, origin: number): number {
  return frame / 2 + (origin - 0.5) * area;
}

/** The box as an element writes it: what a move reads. */
export interface WrittenBox {
  readonly x?: unknown;
  readonly y?: unknown;
  readonly width?: unknown;
  readonly height?: unknown;
  readonly origin?: unknown;
}

/**
 * The box's `x` and `y` now: a keyed axis's value at the playhead (`keyed`), a written number, or, for an axis nothing
 * writes, the place it is drawn at with its `origin` kept (the box's size from its `width` and `height`, or the size
 * its content takes, `p.rect`).
 */
export function boxNow(p: Placed, box: WrittenBox | undefined, keyed: { x?: number; y?: number } = {}): Point {
  const origin = BOX_ORIGIN_POINT[(box?.origin as BoxOrigin | undefined) ?? "topLeft"] ?? BOX_ORIGIN_POINT.topLeft;
  const aspect = p.rect.h > 0 ? p.rect.w / p.rect.h : 1;
  const width = typeof box?.width === "number" ? box.width : undefined;
  const height = typeof box?.height === "number" ? box.height : undefined;
  const areaW = width ?? (height !== undefined ? height * aspect : p.rect.w);
  const areaH = height ?? (width !== undefined ? width / aspect : p.rect.h);
  const axis = (k: "x" | "y", frame: number, area: number, o: number): number => {
    const key = keyed[k];
    if (key !== undefined) return key;
    const written = box?.[k];
    return typeof written === "number" ? written : placedAxis(frame, area, o);
  };
  return {
    x: axis("x", p.frame.width, areaW, origin.x),
    y: axis("y", p.frame.height, areaH, origin.y),
  };
}

/** The box's new `x` and `y` for a move of (dx, dy) composition pixels on screen, in whole pixels. */
export function movedBox(p: Placed, now: Point, dx: number, dy: number): Point {
  const own = throughView(p.view, dx, dy);
  return { x: round(now.x + own.x, 0), y: round(now.y + own.y, 0) };
}

const SCALE_MIN = 0.01;
const SCALE_MAX = 10;

/**
 * The scale after a corner is dragged from `from` to `to` (composition pixels): the distance from the anchor grown or
 * shrunk, read in the element's own pixels so its turn and the camera do not count. With `oneAxis` (Shift), only the
 * axis the drag stretches more changes.
 */
export function scaleDrag(p: Placed, anchor: Point, scale: Point, from: Point, to: Point, oneAxis: boolean): Point {
  const inv = invert(p.matrix);
  if (!inv) return scale;
  const a = anchorOf(p, anchor);
  const f = apply(inv, from),
    t = apply(inv, to);
  const v0 = { x: f.x - a.x, y: f.y - a.y },
    v1 = { x: t.x - a.x, y: t.y - a.y };
  const clamp = (v: number) => round(Math.min(SCALE_MAX, Math.max(SCALE_MIN, v)), 3);
  if (oneAxis) {
    const rx = Math.abs(v0.x) > 1e-6 ? v1.x / v0.x : 1;
    const ry = Math.abs(v0.y) > 1e-6 ? v1.y / v0.y : 1;
    return Math.abs(rx - 1) >= Math.abs(ry - 1)
      ? { x: clamp(scale.x * rx), y: scale.y }
      : { x: scale.x, y: clamp(scale.y * ry) };
  }
  const len = v0.x * v0.x + v0.y * v0.y;
  if (len < 1e-9) return scale;
  // The pointer projected on the line from the anchor through where it was pressed: across that line counts for nothing.
  const factor = (v1.x * v0.x + v1.y * v0.y) / len;
  return { x: clamp(scale.x * factor), y: clamp(scale.y * factor) };
}

/** Degrees in (-180, 180]. */
const wrap = (deg: number): number => {
  const d = ((((deg + 180) % 360) + 360) % 360) - 180;
  return d === -180 ? 180 : d;
};

/**
 * The rotation after the grip is dragged from `from` to `to` (composition pixels), turned about the anchor: degrees
 * clockwise as `transform.rotation` writes them. With `snap` (Shift), on a multiple of 15°.
 */
export function rotateDrag(p: Placed, anchor: Point, base: number, from: Point, to: Point, snap: boolean): number {
  const c = apply(p.matrix, anchorOf(p, anchor));
  const angle = (q: Point) => (Math.atan2(q.y - c.y, q.x - c.x) * 180) / Math.PI;
  // A view that mirrors (a negative scale above it) turns the other way on screen.
  const mirrored = p.view.a * p.view.d - p.view.b * p.view.c < 0;
  const turned = base + wrap(angle(to) - angle(from)) * (mirrored ? -1 : 1);
  return snap ? Math.round(turned / 15) * 15 + 0 : round(turned, 2);
}

/** A drag in progress, as the frame previews it. */
export type Gesture =
  | { readonly kind: "move"; readonly from: Point; readonly to: Point }
  | { readonly kind: "scale"; readonly from: Point; readonly to: Point }
  | { readonly kind: "rotate"; readonly by: number; readonly scale: Point };

/**
 * The matrix the frame is drawn with while a drag runs: where the element will be once the edit is made. A move goes
 * by the view (the box's numbers move under the camera); a scale and a turn are about the anchor, in the element's
 * own pixels.
 */
export function previewMatrix(p: Placed, anchor: Point, g: Gesture): Matrix {
  if (g.kind === "move") {
    const d = apply(p.view, { x: g.to.x - g.from.x, y: g.to.y - g.from.y });
    return multiply(translate(d.x, d.y), p.matrix);
  }
  const a = anchorOf(p, anchor);
  const about = (m: Matrix) => multiply(multiply(p.matrix, multiply(translate(a.x, a.y), m)), translate(-a.x, -a.y));
  if (g.kind === "scale") {
    const ratio = (to: number, from: number) => (from > 1e-9 ? to / from : 1);
    return about(scaling(ratio(g.to.x, g.from.x), ratio(g.to.y, g.from.y)));
  }
  const { x, y } = g.scale;
  if (x < 1e-9 || y < 1e-9) return p.matrix;
  // The turn sits before the scale in the element's transform: undo the scale, turn, scale again.
  return about(multiply(scaling(1 / x, 1 / y), multiply(rotation(g.by), scaling(x, y))));
}

/** Whether a kind takes the handles: its schema has both a `box` to move and a `transform` to scale and turn. */
export const takesHandles = (kind: Parameters<typeof kindTakes>[0]): boolean =>
  kindTakes(kind, "box") && kindTakes(kind, "transform");

const SCALE_PATHS = ["transform.scale.x", "transform.scale.y"] as const;
const BOX_PATHS = ["box.x", "box.y"] as const;

/**
 * What the handles may change on element `id`: a prop that is locked (written as code) or bound (to a value the file
 * declares) is not written, nor a value a generator drives, nor anything the element's track refuses.
 */
export function gripsOf(state: ResolvedState, id: string): Grips {
  const aff = affordances(state, id);
  if (!aff || !takesHandles(aff.kind)) return { move: false, scale: false, rotate: false };
  const generated = new Set(
    lanesOf(state, id)
      .filter((l) => l.generator)
      .map((l) => l.path),
  );
  const can = (prop: "box" | "transform", paths: readonly string[]) =>
    aff.props[prop] !== "locked" &&
    aff.props[prop] !== "bound" &&
    aff.actions.includes(`${prop}/update`) &&
    !paths.some((path) => generated.has(path));
  return {
    move: can("box", BOX_PATHS),
    scale: can("transform", SCALE_PATHS),
    rotate: can("transform", ["transform.rotation"]),
  };
}

/** The element's values the handles read, at composition time `t`: its box's place, its scale, turn and anchor. */
export interface Now {
  readonly box: Point;
  readonly scale: Point;
  readonly rotation: number;
  readonly anchor: Point;
}

/** What the handles' values are on element `id` at composition time `t`, keys read at the playhead's frame. */
export function valuesNow(state: ResolvedState, id: string, t: number, p: Placed): Now {
  const lanes = new Map(lanesOf(state, id).map((l) => [l.path, l]));
  const props = state.tree.byId.get(id)?.props;
  const keyed = (path: string): number | undefined => {
    const lane: Lane | undefined = lanes.get(path);
    if (!lane || lane.keys.length === 0) return undefined;
    const v = valueAt(state, id, path, keyTime(state, id, path, t), lane);
    return typeof v === "number" ? v : undefined;
  };
  const num = (path: string): number | undefined => {
    const v = keyed(path) ?? readPath(props, path);
    return typeof v === "number" ? v : undefined;
  };
  const written = readPath(props, "transform.scale");
  const uniform = typeof written === "number" ? written : undefined;
  const box = readPath(props, "box");
  const bx = keyed("box.x"),
    by = keyed("box.y");
  return {
    box: boxNow(p, isObject(box) ? box : undefined, {
      ...(bx !== undefined ? { x: bx } : {}),
      ...(by !== undefined ? { y: by } : {}),
    }),
    scale: {
      x: keyed("transform.scale.x") ?? uniform ?? num("transform.scale.x") ?? 1,
      y: keyed("transform.scale.y") ?? uniform ?? num("transform.scale.y") ?? 1,
    },
    rotation: num("transform.rotation") ?? 0,
    anchor: { x: num("transform.anchor.x") ?? 0.5, y: num("transform.anchor.y") ?? 0.5 },
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * The one edit a drag makes, or null when it changes nothing. A value with keys always gets a key at the playhead
 * (`key/add`), and so does every value when `autoKey` is on; otherwise the value is written as a constant
 * (`box/update`, `transform/update`). A scale is one value: when either axis has keys, both are keyed. A value's first
 * key, made after its start, is kept from changing what came before by a key at 0 holding the old value. More than
 * one action goes as one `batch/apply`, so the drag is undone in one step.
 */
export function dragEdit(
  state: ResolvedState,
  id: string,
  t: number,
  writes: readonly Write[],
  autoKey: boolean,
): ActionInput | null {
  const changed = writes.filter((w) => Math.abs(w.to - w.from) > 1e-9);
  if (changed.length === 0) return null;
  const keyedPaths = new Set(
    lanesOf(state, id)
      .filter((l) => l.keys.length > 0)
      .map((l) => l.path),
  );
  const scaleKeyed = SCALE_PATHS.some((path) => keyedPaths.has(path));
  const isKeyed = (path: Write["path"]) =>
    autoKey || keyedPaths.has(path) || (scaleKeyed && (SCALE_PATHS as readonly string[]).includes(path));
  const props = state.tree.byId.get(id)?.props;
  const actions: ActionInput[] = [];
  const box: Record<string, number> = {};
  const transform: Record<string, unknown> = {};
  for (const w of changed) {
    if (isKeyed(w.path)) {
      const at = keyTime(state, id, w.path, t);
      // `key/add` keeps a constant written at the path as the first key itself; a value written elsewhere (a uniform
      // scale) or not at all (an unplaced box) is kept here.
      if (!keyedPaths.has(w.path) && at > 1e-9 && typeof readPath(props, w.path) !== "number")
        actions.push({ type: "key/add", params: { id, path: w.path, at: 0, value: w.from } });
      actions.push({ type: "key/add", params: { id, path: w.path, at, value: w.to } });
    } else if (w.path === "box.x" || w.path === "box.y") box[w.path.slice(4)] = w.to;
    else if (w.path === "transform.rotation") transform.rotation = w.to;
  }
  // A scale written as a constant is one value: a number when both axes agree, else both axes.
  const scales = writes.filter((w) => (SCALE_PATHS as readonly string[]).includes(w.path));
  if (scales.some((w) => !isKeyed(w.path) && Math.abs(w.to - w.from) > 1e-9)) {
    const x = scales.find((w) => w.path === "transform.scale.x"),
      y = scales.find((w) => w.path === "transform.scale.y");
    const sx = x?.to ?? 1,
      sy = y?.to ?? 1;
    transform.scale = Math.abs(sx - sy) < 1e-9 ? sx : { x: sx, y: sy };
  }
  if (Object.keys(box).length > 0) actions.unshift({ type: "box/update", params: { id, box } });
  if (Object.keys(transform).length > 0)
    actions.unshift({ type: "transform/update", params: { id, transform } as never });
  if (actions.length === 0) return null;
  return actions.length === 1 ? actions[0]! : { type: "batch/apply", params: { actions } };
}

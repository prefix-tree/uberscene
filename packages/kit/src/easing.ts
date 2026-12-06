// The easing curves every moving value uses, and the one function that reads a curve of keys. The player draws with
// them, the editor splits curves with them, and speed ramps integrate them, so all three agree on every frame.
import { mixColor } from "./color";
import type { Easing } from "./jsx/enums";
import { clamp01 } from "./math";

type Fn = (x: number) => number;

/** CSS cubic-bezier(x1, y1, x2, y2) solved for y at a given x by bisection. */
function bezier(x1: number, y1: number, x2: number, y2: number): Fn {
  const cx = 3 * x1,
    bx = 3 * (x2 - x1) - cx,
    ax = 1 - cx - bx;
  const cy = 3 * y1,
    by = 3 * (y2 - y1) - cy,
    ay = 1 - cy - by;
  const sampleX = (u: number): number => ((ax * u + bx) * u + cx) * u;
  const sampleY = (u: number): number => ((ay * u + by) * u + cy) * u;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0,
      hi = 1,
      u = x;
    for (let i = 0; i < 24; i++) {
      const sx = sampleX(u);
      if (Math.abs(sx - x) < 1e-6) break;
      if (sx < x) lo = u;
      else hi = u;
      u = (lo + hi) / 2;
    }
    return sampleY(u);
  };
}

const inOut =
  (f: Fn): Fn =>
  (x) =>
    x < 0.5 ? f(2 * x) / 2 : 1 - f(2 - 2 * x) / 2;
const out =
  (f: Fn): Fn =>
  (x) =>
    1 - f(1 - x);
const pow =
  (n: number): Fn =>
  (x) =>
    x ** n;
const sineIn: Fn = (x) => 1 - Math.cos((x * Math.PI) / 2);
const expoIn: Fn = (x) => (x === 0 ? 0 : 2 ** (10 * x - 10));
const circIn: Fn = (x) => 1 - Math.sqrt(1 - x * x);
const backIn =
  (s: number): Fn =>
  (x) =>
    (s + 1) * x * x * x - s * x * x;
const elasticIn =
  (p: number): Fn =>
  (x) =>
    x === 0 ? 0 : x === 1 ? 1 : -(2 ** (10 * x - 10)) * Math.sin(((x * 10 - 10.75) * (2 * Math.PI)) / p);
const bounceFull: Fn = (x) => {
  const n1 = 7.5625,
    d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) {
    x -= 1.5 / d1;
    return n1 * x * x + 0.75;
  }
  if (x < 2.5 / d1) {
    x -= 2.25 / d1;
    return n1 * x * x + 0.9375;
  }
  x -= 2.625 / d1;
  return n1 * x * x + 0.984375;
};
/** A bounce blended toward linear by `1 - h`: `h = 1` is the full bounce, smaller values damp it. */
const bounceOut =
  (h: number): Fn =>
  (x) =>
    x + (bounceFull(x) - x) * h;

/** A spring's physics: mass, damping and stiffness. */
export interface SpringConfig {
  readonly mass?: number;
  readonly damping?: number;
  readonly stiffness?: number;
}

/**
 * Where a spring released at rest from `from` toward `to` is after `time` seconds: the closed-form
 * damped oscillator, under-, critically or over-damped. Defaults are mass 1, damping 10, stiffness 100.
 */
export function springAt(
  time: number,
  from: number,
  to: number,
  { mass = 1, damping = 10, stiffness = 100 }: SpringConfig = {},
): number {
  if (time <= 0) return from;
  const w0 = Math.sqrt(stiffness / mass),
    zeta = damping / (2 * Math.sqrt(stiffness * mass)),
    x0 = from - to;
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    return (
      to + Math.exp(-zeta * w0 * time) * (x0 * Math.cos(wd * time) + ((zeta * w0 * x0) / wd) * Math.sin(wd * time))
    );
  }
  if (zeta === 1) return to + Math.exp(-w0 * time) * (x0 + w0 * x0 * time);
  const r1 = -w0 * (zeta - Math.sqrt(zeta * zeta - 1)),
    r2 = -w0 * (zeta + Math.sqrt(zeta * zeta - 1));
  return to + ((-r2 * x0) / (r1 - r2)) * Math.exp(r1 * time) + ((r1 * x0) / (r1 - r2)) * Math.exp(r2 * time);
}

/** The default spring squeezed into 0..1: it settles (to about 0.1%) at x = 1, overshooting about 16% on the way. */
const SPRING_SETTLE = Math.log(1000) / 5;
const springEase: Fn = (x) => (x >= 1 ? 1 : springAt(x * SPRING_SETTLE, 0, 1));

const quadIn = pow(2),
  cubicIn = pow(3),
  quartIn = pow(4),
  quintIn = pow(5);
const back = backIn(1.70158),
  backStrong = backIn(2.6);
const elastic = elasticIn(3),
  elasticSoft = elasticIn(4.5);
const bounce = bounceOut(1),
  bounceSmall = bounceOut(0.5);

export const EASING_FN: Readonly<Record<Easing, Fn>> = {
  linear: (x) => x,
  ease: bezier(0.25, 0.1, 0.25, 1),
  easeIn: bezier(0.42, 0, 1, 1),
  easeOut: bezier(0, 0, 0.58, 1),
  easeInOut: bezier(0.42, 0, 0.58, 1),
  hold: (x) => (x >= 1 ? 1 : 0),
  bezier: bezier(0.25, 0.1, 0.25, 1),
  smoothstep: (x) => x * x * (3 - 2 * x),
  smootherstep: (x) => x * x * x * (x * (x * 6 - 15) + 10),
  snappy: bezier(0.2, 0.9, 0.3, 1),
  smooth: inOut(sineIn),
  spring: springEase,
  easeInQuad: quadIn,
  easeOutQuad: out(quadIn),
  easeInOutQuad: inOut(quadIn),
  easeInCubic: cubicIn,
  easeOutCubic: out(cubicIn),
  easeInOutCubic: inOut(cubicIn),
  easeInQuart: quartIn,
  easeOutQuart: out(quartIn),
  easeInOutQuart: inOut(quartIn),
  easeInQuint: quintIn,
  easeOutQuint: out(quintIn),
  easeInOutQuint: inOut(quintIn),
  easeInSine: sineIn,
  easeOutSine: out(sineIn),
  easeInOutSine: inOut(sineIn),
  easeInExpo: expoIn,
  easeOutExpo: out(expoIn),
  easeInOutExpo: inOut(expoIn),
  easeInCirc: circIn,
  easeOutCirc: out(circIn),
  easeInOutCirc: inOut(circIn),
  easeInBack: back,
  easeOutBack: out(back),
  easeInOutBack: inOut(back),
  easeInBackStrong: backStrong,
  easeOutBackStrong: out(backStrong),
  easeInOutBackStrong: inOut(backStrong),
  easeInElastic: elastic,
  easeOutElastic: out(elastic),
  easeInOutElastic: inOut(elastic),
  easeInElasticSoft: elasticSoft,
  easeOutElasticSoft: out(elasticSoft),
  easeInOutElasticSoft: inOut(elasticSoft),
  easeInBounce: out(bounce),
  easeOutBounce: bounce,
  easeInOutBounce: inOut(out(bounce)),
  easeInBounceSmall: out(bounceSmall),
  easeOutBounceSmall: bounceSmall,
  easeInOutBounceSmall: inOut(out(bounceSmall)),
};

/** An easing name spelled the way it was before 0.6, which free code still takes: `"easeIn"` and the like now. */
export type OldEasing = "ease-in" | "ease-out" | "ease-in-out";

/** The easing names spelled in kebab-case before 0.6, and their spelling since. */
const OLD_EASINGS: Readonly<Record<OldEasing, Easing>> = {
  "ease-in": "easeIn",
  "ease-out": "easeOut",
  "ease-in-out": "easeInOut",
};
const warned = new Set<string>();

/**
 * The curve an easing name names, for free code (`interpolate`, `progress`, `ease`): an old spelling such as
 * `"ease-in-out"` still works, with one warning per name that says the new one. A JSX prop takes only the new spelling.
 * Undefined for a name that is no easing.
 */
export function easingCurve(name: string | undefined): Fn | undefined {
  if (name === undefined) return undefined;
  // Own keys only: `toString` or `constructor` would otherwise read a function every object inherits.
  if (Object.hasOwn(EASING_FN, name)) return EASING_FN[name as Easing];
  const now = Object.hasOwn(OLD_EASINGS, name) ? OLD_EASINGS[name as OldEasing] : undefined;
  if (now === undefined) return undefined;
  if (!warned.has(name)) {
    warned.add(name);
    console.warn(`easing "${name}" is now "${now}"; the old name still works in code, but not in a prop`);
  }
  return EASING_FN[now];
}

/** `name` applied to `x` clamped to 0..1; an unknown or missing name is linear. */
export function ease(name: string | undefined, x: number): number {
  const fn = easingCurve(name) ?? EASING_FN.linear;
  return fn(clamp01(x));
}

/** One key of a curve: a value at a time, and the easing of the move that leaves it. */
export interface CurveKey {
  readonly at: number;
  readonly value: unknown;
  readonly easing?: string | undefined;
}

/**
 * How the values of a curve move between two keys: `number` (numbers, and lists of numbers of one length), `color`
 * (CSS colours, through OKLab), `points` (lists of `{ x, y }`, point by point, bezier handles too; a shorter list gains
 * points on its longest sides first) or `outline` (the same, for a closed outline, whose side from its last point back
 * to its first may gain points too). Anything a kind cannot read steps.
 */
export type CurveBlend = "number" | "color" | "points" | "outline";

/**
 * The value of a curve at `t`, keys sorted by `at`. It holds before the first key and after the last; between two keys
 * it moves by the easing of the key it leaves, as `blend` says (`CurveBlend`); what it cannot move steps.
 * `easeBy` replaces the easing lookup (the player passes one that warns on an unknown name).
 */
export function curveAt(
  keys: readonly CurveKey[],
  t: number,
  easeBy: (name: string | undefined, x: number) => number = ease,
  blend: CurveBlend = "number",
): unknown {
  const first = keys[0];
  if (!first) return undefined;
  const last = keys[keys.length - 1]!;
  if (t <= first.at) return first.value;
  if (t >= last.at) return last.value;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]!;
    const b = keys[i + 1]!;
    if (t < a.at || t >= b.at) continue;
    const span = b.at - a.at;
    const u = span <= 0 ? 1 : easeBy(a.easing, (t - a.at) / span);
    if (blend === "color")
      return typeof a.value === "string" && typeof b.value === "string"
        ? (mixColor(a.value, b.value, u) ?? a.value)
        : a.value;
    if (blend === "points" || blend === "outline")
      return pointsBetween(a.value, b.value, u, blend === "outline") ?? a.value;
    if (typeof a.value === "number" && typeof b.value === "number") return a.value + (b.value - a.value) * u;
    if (numberList(a.value) && numberList(b.value) && a.value.length === b.value.length) {
      const to = b.value;
      return a.value.map((v, j) => v + (to[j]! - v) * u);
    }
    return a.value;
  }
  return last.value;
}

interface Vec {
  readonly x: number;
  readonly y: number;
}
interface PathPoint extends Vec {
  readonly handleIn?: Vec | undefined;
  readonly handleOut?: Vec | undefined;
}
type MovedPoint = { x: number; y: number; handleIn?: Vec; handleOut?: Vec };

/**
 * Two lists of `{ x, y }`, `u` of the way from the first to the second; null for anything else. Bezier handles move
 * too: a handle written on one side only moves from its point, as a missing handle is the point itself. Lists of
 * different lengths are evened first: the shorter gains points on its longest sides (`withPoints`), drawn where the
 * line already ran, so the shape does not change at the key and every point has one to move to.
 */
function pointsBetween(fromList: unknown, toList: unknown, u: number, closed: boolean): MovedPoint[] | null {
  if (!pointList(fromList) || !pointList(toList) || fromList.length === 0 || toList.length === 0) return null;
  const n = Math.max(fromList.length, toList.length);
  const from = withPoints(fromList, n, closed);
  const to = withPoints(toList, n, closed);
  const mix = (a: Vec, b: Vec): Vec => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  return from.map((p, i) => {
    const q = to[i]!;
    const out: MovedPoint = { ...mix(p, q) };
    if (p.handleIn || q.handleIn) out.handleIn = mix(p.handleIn ?? p, q.handleIn ?? q);
    if (p.handleOut || q.handleOut) out.handleOut = mix(p.handleOut ?? p, q.handleOut ?? q);
    return out;
  });
}

/**
 * `points` with `n` points in all, drawing the same line: while it has too few, its longest side, from a point to the
 * next, is cut in half. A straight side gains its midpoint; a curved one is cut where the curve is half way along its
 * parameter (de Casteljau), the new point taking the handles that keep both halves on the old curve, and the two
 * points beside it handles shortened to match. A `closed` outline's side from its last point back to its first is a
 * side too; an open line's is not, since nothing is drawn there.
 */
function withPoints(points: readonly PathPoint[], n: number, closed: boolean): readonly PathPoint[] {
  if (points.length >= n) return points;
  if (points.length === 1) return Array.from({ length: n }, () => points[0]!);
  const list: PathPoint[] = [...points];
  while (list.length < n) {
    const sides = closed ? list.length : list.length - 1;
    let longest = 0,
      reach = -1;
    for (let i = 0; i < sides; i++) {
      const length = sideLength(list[i]!, list[(i + 1) % list.length]!);
      if (length > reach) [longest, reach] = [i, length];
    }
    const next = (longest + 1) % list.length;
    const [a, mid, b] = halve(list[longest]!, list[next]!);
    list[longest] = a;
    list[next] = b;
    list.splice(longest + 1, 0, mid);
  }
  return list;
}

/** How long a side looks: its control polygon, which is the chord for a straight side. */
function sideLength(a: PathPoint, b: PathPoint): number {
  const c1 = a.handleOut ?? a,
    c2 = b.handleIn ?? b;
  return Math.hypot(c1.x - a.x, c1.y - a.y) + Math.hypot(c2.x - c1.x, c2.y - c1.y) + Math.hypot(b.x - c2.x, b.y - c2.y);
}

/** A side cut at its half way: its first point, the new point, its last point, with handles that keep the curve. */
function halve(a: PathPoint, b: PathPoint): [PathPoint, PathPoint, PathPoint] {
  const half = (p: Vec, q: Vec): Vec => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  if (!a.handleOut && !b.handleIn) return [a, half(a, b), b];
  const c1 = a.handleOut ?? a,
    c2 = b.handleIn ?? b;
  const p01 = half(a, c1),
    p12 = half(c1, c2),
    p23 = half(c2, b);
  const p012 = half(p01, p12),
    p123 = half(p12, p23);
  const mid = half(p012, p123);
  return [
    { ...a, handleOut: p01 },
    { ...mid, handleIn: p012, handleOut: p123 },
    { ...b, handleIn: p23 },
  ];
}

function isVec(v: unknown): v is Vec {
  return typeof v === "object" && v !== null && typeof (v as Vec).x === "number" && typeof (v as Vec).y === "number";
}

function pointList(v: unknown): v is readonly PathPoint[] {
  return (
    Array.isArray(v) &&
    v.every(
      (p) =>
        isVec(p) &&
        ((p as PathPoint).handleIn === undefined || isVec((p as PathPoint).handleIn)) &&
        ((p as PathPoint).handleOut === undefined || isVec((p as PathPoint).handleOut)),
    )
  );
}

function numberList(v: unknown): v is readonly number[] {
  return Array.isArray(v) && v.every((x) => typeof x === "number");
}

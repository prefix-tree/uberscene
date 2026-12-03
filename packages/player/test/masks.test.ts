// Several masks on one element, joined by their `mode` in file order, with their values read at the frame's time
// (#235). What the painter draws is checked on a canvas that keeps alpha only (`alpha-canvas.ts`).
import { masksOf } from "../src/elements/footage/canvas";
import { type AlphaCanvas, alphaCanvas } from "./helpers/alpha-canvas";
import { FakeFrame, FakeFrameSource } from "./helpers/fakes";
import { type ItemSpec, makeState } from "./helpers/state";
import { buildFramePlan, CanvasPainter, type DrawOp, type Frame, type FramePlan, type MaskSpec } from "./internal";

const W = 20,
  H = 10;

/** A mask spec as the plan gives it, `add`, hard, whole and not inverted unless said. */
const mask = (spec: Partial<MaskSpec>): MaskSpec => ({
  mode: "add",
  feather: 0,
  inverted: false,
  opacity: 1,
  ...spec,
});
/** A rectangle across the whole height, from `x0` to `x1` as fractions of the width. */
const band = (x0: number, x1: number) => ({ rect: { x: x0, y: 0, width: x1 - x0, height: 1 } });

/** The element, a frame that covers the composition, painted through `masks`; the canvases the painter made. */
function paint(masks: readonly MaskSpec[]): { out: AlphaCanvas; made: number } {
  const out = alphaCanvas(W, H);
  let made = 0;
  const create = (w: number, h: number) => {
    made++;
    return alphaCanvas(w, h) as unknown as OffscreenCanvas;
  };
  const op: DrawOp = {
    id: "c",
    kind: "video",
    rect: { x: 0, y: 0, w: W, h: H },
    matrix: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
    fit: "stretch",
    opacity: 1,
    blend: "source-over",
    filter: "",
    borderRadius: 0,
    ...(masks.length > 0 ? { masks } : {}),
  };
  const plan: FramePlan = { time: 0, frame: 0, background: "#000", clear: true, ops: [op], warnings: [] };
  new CanvasPainter(W, H, create).paint(out.getContext("2d")!, plan, {
    frames: new Map<string, Frame | null>([["c", new FakeFrame(new FakeFrameSource("a"), 0, 1 / 30)]]),
    nested: new Map(),
  });
  return { out, made };
}

/** The alpha along the middle row, at each pixel. */
const row = (c: AlphaCanvas) => Array.from({ length: W }, (_, x) => Math.round(c.at(x, 5) * 100) / 100);

describe("the painter joins an element's masks in file order", () => {
  it("adds two masks: what either shows", () => {
    const { out } = paint([mask({ shape: band(0, 0.3) }), mask({ shape: band(0.7, 1) })]);
    expect([out.at(2, 5), out.at(10, 5), out.at(17, 5)]).toEqual([1, 0, 1]);
  });

  it("subtracts a mask from the ones before it", () => {
    const { out } = paint([mask({ shape: band(0, 1) }), mask({ shape: band(0.4, 0.6), mode: "subtract" })]);
    expect([out.at(2, 5), out.at(10, 5), out.at(17, 5)]).toEqual([1, 0, 1]);
  });

  it("intersects: keeps only where both show", () => {
    const { out } = paint([mask({ shape: band(0, 0.6) }), mask({ shape: band(0.4, 1), mode: "intersect" })]);
    expect([out.at(2, 5), out.at(10, 5), out.at(17, 5)]).toEqual([0, 1, 0]);
  });

  it("starts from the whole element when the first mask subtracts or intersects, and from nothing when it adds", () => {
    const { out } = paint([mask({ shape: band(0.4, 0.6), mode: "subtract" })]);
    expect([out.at(2, 5), out.at(10, 5), out.at(17, 5)]).toEqual([1, 0, 1]);
    // A lone intersect meets the whole element: its own region shows, as an add mask's would.
    const lone = paint([mask({ shape: band(0.4, 0.6), mode: "intersect" })]).out;
    expect([lone.at(2, 5), lone.at(10, 5), lone.at(17, 5)]).toEqual([0, 1, 0]);
    expect(row(lone)).toEqual(row(paint([mask({ shape: band(0.4, 0.6) })]).out));
  });

  it("lets half through for a mask at opacity 0.5", () => {
    const { out } = paint([mask({ shape: band(0, 0.5), opacity: 0.5 })]);
    expect([out.at(2, 5), out.at(15, 5)]).toEqual([0.5, 0]);
    // A subtract at 0.5 takes half away.
    const cut = paint([mask({ shape: band(0, 1) }), mask({ shape: band(0.5, 1), mode: "subtract", opacity: 0.5 })]);
    expect([cut.out.at(2, 5), cut.out.at(15, 5)]).toEqual([1, 0.5]);
  });

  it("inverts each mask on its own before it joins", () => {
    const { out } = paint([mask({ shape: band(0, 0.5), inverted: true }), mask({ shape: band(0, 0.2) })]);
    expect([out.at(2, 5), out.at(7, 5), out.at(15, 5)]).toEqual([1, 0, 1]);
  });

  it("clips by one hard, whole add mask without a canvas of its own (the fast path)", () => {
    const { out, made } = paint([mask({ shape: band(0, 0.5) })]);
    expect(made).toBe(0);
    expect([out.at(2, 5), out.at(15, 5)]).toEqual([1, 0]);
    // Anything more goes through the mask layer.
    expect(paint([mask({ shape: band(0, 0.5), inverted: true })]).made).toBeGreaterThan(0);
    expect(paint([mask({ shape: band(0, 0.5), opacity: 0.9 })]).made).toBeGreaterThan(0);
  });
});

describe("masksOf", () => {
  const corners = (x: number) => [
    { x, y: 0 },
    { x: x + 4, y: 0 },
    { x: x + 4, y: 4 },
    { x, y: 4 },
  ];
  const children: ItemSpec[] = [
    { id: "m1", kind: "mask", props: { shape: band(0, 0.5) } },
    { id: "skip", kind: "mask", props: {} },
    {
      id: "m2",
      kind: "mask",
      props: { type: "drawn", mode: "intersect", path: { points: corners(0) }, opacity: 0, feather: 3 },
      children: [
        { id: "k1", kind: "keyframe", props: { property: "mask.path.points", at: 0, value: corners(0) } },
        { id: "k2", kind: "keyframe", props: { property: "mask.path.points", at: 2, value: corners(10) } },
        { id: "k3", kind: "keyframe", props: { property: "mask.opacity", at: 0, value: 0 } },
        { id: "k4", kind: "keyframe", props: { property: "mask.opacity", at: 1, value: 1 } },
      ],
    },
  ];
  const state = makeState({
    width: W,
    height: H,
    tracks: [{ id: "main", items: [{ id: "c", kind: "clip", source: { in: 0, out: 4, asset: "a" }, children }] }],
  });
  const kids = state.items.get("c")!.children.map((id) => state.items.get(id)!);

  it("gives every mask in file order, leaving out one with no outline", () => {
    const masks = masksOf(kids, state.items, 0);
    expect(masks.map((m) => m.mode)).toEqual(["add", "intersect"]);
    expect(masks[0]).toEqual({ shape: band(0, 0.5), mode: "add", feather: 0, inverted: false, opacity: 1 });
  });

  it("reads each mask's keys at the time into the element: the outline point by point, the opacity", () => {
    const at = (rel: number) => masksOf(kids, state.items, rel)[1]!;
    expect(at(0).path).toEqual({ points: corners(0), closed: true });
    expect(at(0).opacity).toBe(0);
    expect(at(1).path!.points[0]).toEqual({ x: 5, y: 0 });
    expect(at(1).opacity).toBe(1);
    expect(at(3).path!.points[0]).toEqual({ x: 10, y: 0 });
    expect(at(1).feather).toBe(3);
  });

  it("puts them on the clip's op in the frame plan", () => {
    const plan = buildFramePlan(state, 1);
    expect(plan.ops[0]!.masks?.map((m) => m.mode)).toEqual(["add", "intersect"]);
  });
});

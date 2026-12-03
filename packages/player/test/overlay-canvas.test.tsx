// An overlay that needs the pixels beneath it (a blend, a mask, a vignette or grain) is drawn into its track's canvas:
// its picture, made by the DOM layer with HTML-in-Canvas, is an op of the frame plan, painted as footage is.
import { act } from "react";

import { overlayPlacement } from "../src/engine";
import { FakeFrameSource, fakeResolver, recorderCanvas, recorderContext } from "./helpers/fakes";
import { mountPlayer } from "./helpers/react";
import { DEFAULT_MANIFEST, type ItemSpec, makeState, type TrackSpec } from "./helpers/state";
import {
  AssetSources,
  backdropTracks,
  buildFramePlan,
  CanvasPainter,
  Compositor,
  captureWarnings,
  type DrawOp,
  type Frame,
  type FramePlan,
  ManualClock,
  trackBands,
} from "./internal";

const clip = (id: string): ItemSpec => ({ id, kind: "clip", source: { in: 0, out: 4, asset: "a" } });
const title = (id: string, props: Record<string, unknown> = {}, children: ItemSpec[] = []): ItemSpec => ({
  id,
  kind: "title",
  start: 0,
  duration: 4,
  props: { text: "Hi", ...props },
  children,
});
const mask: ItemSpec = { id: "m", kind: "mask", props: { shape: { rect: { x: 0, y: 0, width: 0.5, height: 1 } } } };
const vignette: ItemSpec = { id: "v", kind: "effect", props: { type: "vignette", params: { amount: 0.6 } } };
const grain: ItemSpec = { id: "g", kind: "effect", props: { type: "grain", params: { amount: 0.3 } } };

const main: TrackSpec = { id: "main", items: [clip("talk")] };
const cutout: TrackSpec = { id: "cutout", layout: "free", items: [{ ...clip("speaker"), start: 0 }] };
const track = (id: string, ...items: ItemSpec[]): TrackSpec => ({ id, layout: "free", items });

describe("an overlay drawn into the canvas", () => {
  beforeEach(() => captureWarnings(() => {}));
  afterEach(() => captureWarnings(null));

  it("counts as canvas content of its track: a blended title between footage splits no canvas", () => {
    const blended = trackBands(
      makeState({ tracks: [main, track("titles", title("h", { blend: "multiply" })), cutout] }),
    );
    expect(blended.count).toBe(1);
    expect(Object.fromEntries(blended.bandOf)).toEqual({ main: 0, titles: 0, cutout: 0 });
    // Its DOM, kept for layout and hit testing, sits above its band.
    expect(blended.slotOf.get("titles")).toBe(0);
    // A plain title between the same footage still needs a canvas above it.
    expect(trackBands(makeState({ tracks: [main, track("titles", title("h")), cutout] })).count).toBe(2);
    // A masked title, or one with a vignette, is canvas content too.
    expect(trackBands(makeState({ tracks: [main, track("t", title("h", {}, [mask])), cutout] })).count).toBe(1);
    expect(trackBands(makeState({ tracks: [main, track("t", title("h", {}, [vignette])), cutout] })).count).toBe(1);
  });

  it("paints overlays above it above it: a plain title over a blended one starts no canvas, footage over both does", () => {
    const bands = trackBands(
      makeState({
        tracks: [main, track("blend", title("b", { blend: "screen" })), track("plain", title("p")), cutout],
      }),
    );
    expect(bands.count).toBe(2);
    expect(Object.fromEntries(bands.bandOf)).toEqual({ main: 0, blend: 0, plain: 0, cutout: 1 });
  });

  it("is not a backdrop beneath the footage: it blends with the background on the canvas", () => {
    expect(backdropTracks(makeState({ tracks: [track("t", title("h", { blend: "multiply" })), main] })).size).toBe(0);
    expect(backdropTracks(makeState({ tracks: [track("t", title("h")), main] })).size).toBe(1);
  });

  it("is an op of the plan with its blend, mask, vignette and grain, at its own box and place", () => {
    const state = makeState({
      width: 640,
      height: 360,
      tracks: [main, track("titles", title("h", { blend: "multiply" }, [mask, vignette, grain]))],
    });
    const plan = buildFramePlan(state, 1);
    expect(plan.ops.map((o) => [o.id, o.kind])).toEqual([
      ["talk", "video"],
      ["h", "overlay"],
    ]);
    const op = plan.ops[1]!;
    const placed = overlayPlacement(state, "h", 1)!;
    expect(op).toMatchObject({
      blend: "multiply",
      opacity: 1,
      filter: "",
      rect: { x: 0, y: 0, w: placed.rect.w, h: placed.rect.h },
      matrix: placed.matrix,
      masks: [{ shape: { rect: { x: 0, y: 0, width: 0.5, height: 1 } }, feather: 0, inverted: false, mode: "add" }],
      post: [
        { type: "vignette", amount: 0.6 },
        { type: "grain", amount: 0.3, seed: 30 },
      ],
    });
    expect(op.shaders).toBeUndefined();
  });

  it("is on the band of its track", () => {
    const plan = buildFramePlan(
      makeState({ tracks: [main, track("cards", title("card")), cutout, track("t", title("h", { blend: "screen" }))] }),
      1,
    );
    expect(plan.ops.map((o) => [o.id, o.band])).toEqual([
      ["talk", undefined],
      ["speaker", 1],
      ["h", 1],
    ]);
  });

  it("leaves a plain overlay to the DOM, and one with a normal blend or a CSS effect", () => {
    const plain = makeState({
      tracks: [
        main,
        track(
          "t",
          title("a"),
          title("b", { blend: "normal" }),
          title("c", {}, [{ id: "e", kind: "effect", props: { type: "blur", params: { radius: 4 } } }]),
          title("d", {}, [{ ...vignette, props: { ...vignette.props, enabled: false } }]),
        ),
      ],
    });
    expect(buildFramePlan(plain, 1).ops.map((o) => o.id)).toEqual(["talk"]);
  });
});

describe("CanvasPainter paints an overlay's picture", () => {
  const picture = { fake: "picture", width: 640, height: 360 } as unknown as OffscreenCanvas;
  const base: DrawOp = {
    id: "h",
    kind: "overlay",
    rect: { x: 0, y: 0, w: 200, h: 100 },
    matrix: { a: 1, b: 0, c: 0, d: 1, e: 50, f: 40 },
    fit: "stretch",
    opacity: 1,
    blend: "multiply",
    filter: "",
    borderRadius: 0,
  };
  function paint(op: Partial<DrawOp>, overlays: ReadonlyMap<string, OffscreenCanvas> = new Map([["h", picture]])) {
    const rec = recorderContext();
    const plan: FramePlan = { time: 0, frame: 0, background: "#000", ops: [{ ...base, ...op }], warnings: [] };
    new CanvasPainter(640, 360, recorderCanvas).paint(rec.ctx, plan, {
      frames: new Map<string, Frame | null>(),
      nested: new Map(),
      overlays,
    });
    return rec.calls;
  }
  const draws = (calls: { name: string; args: unknown[] }[]) => calls.filter((c) => c.name === "drawImage");

  it("draws the whole frame's picture at no transform, under its blend", () => {
    const calls = paint({});
    const draw = draws(calls);
    expect(draw).toHaveLength(1);
    expect(draw[0]!.args).toEqual([picture, 0, 0, 640, 360]);
    const before = calls.slice(0, calls.indexOf(draw[0]!));
    expect(before.filter((c) => c.name === "set:globalCompositeOperation").map((c) => c.args[0])).toContain("multiply");
    expect(before.filter((c) => c.name === "setTransform").at(-1)!.args).toEqual([1, 0, 0, 1, 0, 0]);
  });

  it("cuts it by its mask, traced in its own box where it is placed", () => {
    const calls = paint({
      masks: [
        {
          shape: { rect: { x: 0, y: 0, width: 0.5, height: 1 } },
          feather: 0,
          inverted: false,
          opacity: 1,
          mode: "add",
        },
      ],
    });
    const at = calls.indexOf(draws(calls)[0]!);
    const before = calls.slice(0, at);
    expect(before.some((c) => c.name === "setTransform" && c.args.join() === "1,0,0,1,50,40")).toBe(true);
    expect(before.find((c) => c.name === "rect")!.args).toEqual([0, 0, 100, 100]);
    expect(before.some((c) => c.name === "clip")).toBe(true);
  });

  it("draws it alone first for a feathered mask, a vignette or grain, then composites it with the blend", () => {
    const calls = paint({
      masks: [
        {
          shape: { rect: { x: 0, y: 0, width: 0.5, height: 1 } },
          feather: 6,
          inverted: false,
          opacity: 1,
          mode: "add",
        },
      ],
      post: [{ type: "vignette", amount: 0.5 }],
    });
    // On the frame's canvas, one draw: the layer, composited with the blend.
    const draw = draws(calls);
    expect(draw).toHaveLength(1);
    expect(draw[0]!.args[0]).not.toBe(picture);
    const before = calls.slice(0, calls.indexOf(draw[0]!));
    expect(before.filter((c) => c.name === "set:globalCompositeOperation").at(-1)!.args[0]).toBe("multiply");
  });

  it("paints nothing for an overlay with no picture: the browser drew it as DOM", () => {
    expect(draws(paint({}, new Map()))).toHaveLength(0);
  });
});

describe("the compositor and the player", () => {
  beforeEach(() => captureWarnings(() => {}));
  afterEach(() => captureWarnings(null));

  it("paints the pictures it is given, and a nested composition never reads them", async () => {
    const state = makeState({ tracks: [main, track("t", title("h", { blend: "screen" }))] });
    const sources = new AssetSources({
      media: fakeResolver(["a"]),
      manifest: DEFAULT_MANIFEST,
      clock: new ManualClock(),
      onError: () => {},
      frameSourceFactory: (id) => new FakeFrameSource(id),
    });
    const picture = { fake: "picture", width: 1920, height: 1080 } as unknown as OffscreenCanvas;
    const comp = new Compositor(state, { sources, createCanvas: recorderCanvas, overlays: new Map([["h", picture]]) });
    const rec = recorderContext();
    comp.attach(rec.ctx);
    await comp.tick(1, { wait: true });
    const drawn = rec.calls.filter((c) => c.name === "drawImage").map((c) => (c.args[0] as { fake: string }).fake);
    expect(drawn).toEqual(["a", "picture"]);
    comp.dispose();
  });

  it("keeps a blended title as DOM where the browser has no HTML-in-Canvas, and says so once", async () => {
    const said: string[] = [];
    captureWarnings((m) => said.push(m));
    const m = await mountPlayer(
      makeState({ tracks: [main, track("t", title("h", { blend: "multiply" }), title("p"))] }),
    );
    await m.seek(1);
    await act(async () => {
      await m.seek(1.5);
    });
    expect(m.container.querySelector('[data-el="h"]')).not.toBeNull();
    expect(m.container.querySelector("[data-shader-box]")).toBeNull();
    expect(said.filter((w) => w.includes('"h" has a blend'))).toHaveLength(1);
    expect(said.some((w) => w.includes('"p"'))).toBe(false);
    await m.unmount();
  });

  it("forgets a picture it is told to, and repaints the moment it is given one at", async () => {
    const m = await mountPlayer(makeState({ tracks: [main, track("t", title("h", { blend: "multiply" }))] }));
    await m.seek(1);
    const ticks: number[] = [];
    const tick = m.ref.core.compositor.tick.bind(m.ref.core.compositor);
    m.ref.core.compositor.tick = (t, o) => {
      ticks.push(t);
      return tick(t, o);
    };
    const picture = recorderCanvas(1920, 1080);
    await m.ref.core.setOverlayPicture("h", picture, 1);
    await m.ref.core.setOverlayPicture("h", null);
    expect(ticks).toEqual([1]);
    await m.unmount();
  });

  it("says whether the canvas holds each overlay's picture of the moment painted, and leaves out a hidden one", async () => {
    const m = await mountPlayer(makeState({ tracks: [main, track("t", title("h", { blend: "multiply" }))] }));
    await m.seek(1);
    const core = m.ref.core;
    // Painted at 1 with no picture yet, then with one drawn at another moment: not ready.
    expect(core.overlayPicturesAt(1)).toBe(false);
    const picture = recorderCanvas(1920, 1080);
    await core.setOverlayPicture("h", picture, 0.5);
    expect(core.overlayPicturesAt(1)).toBe(false);
    await core.setOverlayPicture("h", picture, 1);
    expect(core.overlayPicturesAt(1)).toBe(true);
    // Hidden, it is left out of the canvas and not waited for; shown again, its picture is back.
    await core.hideOverlay("h", true);
    expect(core.overlayPicturesAt(1)).toBe(true);
    await core.hideOverlay("h", false);
    expect(core.overlayPicturesAt(1)).toBe(true);
    await m.unmount();
  });
});

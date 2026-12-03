import { overlayPlacement, spaceOf } from "../src/engine";
import { FakeFrame, FakeFrameSource, recorderCanvas, recorderContext } from "./helpers/fakes";
import { mountPlayer } from "./helpers/react";
import { type ItemSpec, makeState, type StateSpec, type TrackSpec } from "./helpers/state";
import {
  buildFramePlan,
  CanvasPainter,
  cameraAt,
  cameraMatrix,
  cameraValuesAt,
  type Frame,
  type Matrix2D,
  trackCamera,
} from "./internal";

const clip = (id: string): ItemSpec => ({ id, kind: "clip", source: { in: 0, out: 4, asset: "a" } });
const shape = (id: string): ItemSpec => ({
  id,
  kind: "shape",
  start: 0,
  duration: 4,
  props: { type: "rectangle", box: { x: 100, y: 50, width: 200, height: 100 }, fill: "#2244ff" },
});
const main: TrackSpec = { id: "main", items: [clip("talk")] };
const cards: TrackSpec = { id: "cards", layout: "free" as const, items: [shape("card")] };
const logo: TrackSpec = { id: "logo", layout: "free" as const, items: [shape("mark")] };
const tracks = [main, cards, logo];
const under = (camera: NonNullable<StateSpec["camera"]>) => makeState({ tracks, camera });
const COMP = { width: 640, height: 360 };

const at = (m: Matrix2D, x: number, y: number): [number, number] => [
  Math.round((m.a * x + m.c * y + m.e) * 1000) / 1000,
  Math.round((m.b * x + m.d * y + m.f) * 1000) / 1000,
];

describe("the camera's matrix", () => {
  it("is nothing while the camera shows everything as written", () => {
    expect(cameraAt(under({ tracks: ["main"] }), 1)).toBeNull();
    expect(cameraAt(makeState({ tracks }), 1)).toBeNull();
  });

  it("moves what it shows the other way when the view moves", () => {
    const m = cameraMatrix({ x: 180, y: -40, zoom: 1, rotation: 0 }, COMP);
    expect(at(m, 320, 180)).toEqual([140, 220]);
  });

  it("zooms about the frame's centre", () => {
    const m = cameraMatrix({ x: 0, y: 0, zoom: 2, rotation: 0 }, COMP);
    expect(at(m, 320, 180)).toEqual([320, 180]);
    expect(at(m, 0, 0)).toEqual([-320, -180]);
  });

  it("puts the point the view moved to at the frame's centre, whatever the zoom", () => {
    const m = cameraMatrix({ x: 100, y: 50, zoom: 3, rotation: 30 }, COMP);
    expect(at(m, 420, 230)).toEqual([320, 180]);
  });

  it("turns what it shows anticlockwise when the view turns clockwise", () => {
    const m = cameraMatrix({ x: 0, y: 0, zoom: 1, rotation: 90 }, COMP);
    // A point to the right of centre ends above it.
    expect(at(m, 420, 180)).toEqual([320, 80]);
  });

  it("reads keys on the video's clock, easing out of the key it leaves", () => {
    const state = under({
      tracks: ["main"],
      props: { zoom: 1.5 },
      keys: [
        ["x", 1, 0],
        ["x", 2, 100],
      ],
    });
    expect(cameraValuesAt(state, 0)).toEqual({ x: 0, y: 0, zoom: 1.5, rotation: 0 });
    expect(cameraValuesAt(state, 1.5)).toEqual({ x: 50, y: 0, zoom: 1.5, rotation: 0 });
    expect(cameraValuesAt(state, 3)).toEqual({ x: 100, y: 0, zoom: 1.5, rotation: 0 });
  });
});

describe("footage under the camera", () => {
  it("is drawn through the camera, and footage outside it is not", () => {
    const plain = buildFramePlan(makeState({ tracks }), 1).ops.find((o) => o.id === "talk")!;
    const moved = buildFramePlan(under({ tracks: ["main"], props: { x: 100, zoom: 2 } }), 1).ops.find(
      (o) => o.id === "talk",
    )!;
    expect(at(plain.matrix, 0, 0)).toEqual([0, 0]);
    // The frame's centre shows what was 100 px right of it, twice the size.
    expect(at(moved.matrix, 420, 180)).toEqual([320, 180]);
    expect(at(moved.matrix, 0, 0)).toEqual([-520, -180]);

    const outside = buildFramePlan(under({ tracks: ["cards"], props: { x: 100, zoom: 2 } }), 1).ops.find(
      (o) => o.id === "talk",
    )!;
    expect(outside.matrix).toEqual(plain.matrix);
  });

  it("plans a file without a camera as it always did", () => {
    expect(buildFramePlan(under({ tracks: ["main"] }), 1)).toEqual(buildFramePlan(makeState({ tracks }), 1));
  });

  it("cuts a wipe in the camera's space", () => {
    const wipe: TrackSpec = {
      id: "main",
      items: [clip("a1"), { id: "x", kind: "transition", duration: 1, props: { type: "wipe" } }, clip("a2")],
    };
    const state = makeState({ tracks: [wipe], camera: { tracks: ["main"], props: { x: 40 } } });
    const op = buildFramePlan(state, 3.5).ops.find((o) => o.clip)!;
    expect(op.clipMatrix).toEqual(cameraAt(state, 3.5));

    const rec = recorderContext();
    new CanvasPainter(640, 360, recorderCanvas).paint(
      rec.ctx,
      { ...buildFramePlan(state, 3.5), ops: [op] },
      {
        frames: new Map<string, Frame | null>([[op.id, new FakeFrame(new FakeFrameSource("a"), 0, 1 / 30)]]),
        nested: new Map(),
      },
    );
    const rect = rec.calls.findIndex((c) => c.name === "rect");
    expect(rec.calls[rect - 2]).toEqual({ name: "setTransform", args: [1, 0, 0, 1, -40, 0] });
  });
});

describe("overlays under the camera", () => {
  const transformOf = (root: Element, id: string): string =>
    (root.querySelector(`[data-el="${id}"]`) as HTMLElement).style.transform;

  it("are placed through the camera, and overlays outside it stay", async () => {
    const m = await mountPlayer(under({ tracks: ["main", "cards"], props: { x: 100 } }));
    await m.seek(1);
    expect(transformOf(m.container, "card")).toBe("matrix(1, 0, 0, 1, 0, 0)");
    expect(transformOf(m.container, "mark")).toBe("matrix(1, 0, 0, 1, 100, 0)");
    await m.unmount();
  });

  it("move when only the camera does", async () => {
    const m = await mountPlayer(
      under({
        tracks: ["cards"],
        keys: [
          ["x", 0, 0],
          ["x", 2, 200],
        ],
      }),
    );
    await m.seek(0);
    expect(transformOf(m.container, "card")).toBe("matrix(1, 0, 0, 1, 100, 0)");
    await m.seek(1);
    expect(transformOf(m.container, "card")).toBe("matrix(1, 0, 0, 1, 0, 0)");
    await m.seek(2);
    expect(transformOf(m.container, "card")).toBe("matrix(1, 0, 0, 1, -100, 0)");
    await m.unmount();
  });
});

describe("a track with a depth under the camera", () => {
  // Four tracks under one camera, far to near: the camera's move reaches them by 0.25, 0.5, 1 and 2.
  const layer = (id: string, depth?: number): TrackSpec => ({
    id,
    layout: "free",
    ...(depth !== undefined ? { depth } : {}),
    items: [shape(`${id}-card`)],
  });
  const layers = [layer("sky", 3), layer("town", 1), layer("hero"), layer("grass", -0.5)];
  const ids = layers.map((l) => l.id);
  const FACTORS = [0.25, 0.5, 1, 2];
  const deep = (props: Record<string, unknown>, more: TrackSpec[] = []) =>
    makeState({ tracks: [...layers, ...more], camera: { tracks: [...ids, ...more.map((m) => m.id)], props } });

  it("takes the camera's pan times its factor", () => {
    const state = deep({ x: 400, y: -80 });
    for (const [i, id] of ids.entries()) {
      const f = FACTORS[i] as number;
      // The frame's centre moves left by the pan the track takes, and down by its share of the tilt.
      expect(at(trackCamera(state, id, 1)!, 320, 180)).toEqual([320 - 400 * f, 180 + 80 * f]);
    }
  });

  it("takes the camera's zoom pulled toward 1 by its factor, about the frame's centre", () => {
    const state = deep({ zoom: 2 });
    for (const [i, id] of ids.entries()) {
      const m = trackCamera(state, id, 1)!;
      const zoom = 1 + (FACTORS[i] as number);
      expect(at(m, 320, 180)).toEqual([320, 180]);
      expect(at(m, 420, 180)).toEqual([320 + 100 * zoom, 180]);
      expect([m.a, m.d]).toEqual([zoom, zoom]);
    }
  });

  it("pulls back toward 1 the same way", () => {
    const state = deep({ zoom: 0.8 });
    expect(ids.map((id) => Math.round(trackCamera(state, id, 1)!.a * 1000) / 1000)).toEqual([0.95, 0.9, 0.8, 0.6]);
  });

  it("is turned like every other track: the roll is the camera's", () => {
    const state = deep({ rotation: 30 });
    const own = trackCamera(state, "hero", 1)!;
    for (const id of ids) expect(trackCamera(state, id, 1)).toEqual(own);
    // With a pan and a zoom on top, the turn (the direction of the matrix's first column) is still the same.
    const moved = deep({ rotation: 30, x: 100, zoom: 1.5 });
    for (const id of ids) {
      const m = trackCamera(moved, id, 1)!;
      expect(Math.atan2(m.b, m.a)).toBeCloseTo(-Math.PI / 6, 10);
    }
  });

  it("follows the camera's keys", () => {
    const state = makeState({
      tracks: layers,
      camera: {
        tracks: ids,
        keys: [
          ["x", 0, 0],
          ["x", 2, 400],
        ],
      },
    });
    expect(ids.map((id) => trackCamera(state, id, 0))).toEqual([null, null, null, null]);
    expect(ids.map((id) => at(trackCamera(state, id, 1)!, 320, 180)[0])).toEqual([270, 220, 120, -80]);
    expect(ids.map((id) => at(trackCamera(state, id, 2)!, 320, 180)[0])).toEqual([220, 120, -80, -480]);
    // Asked again, and out of order, each track still gets its own.
    expect(at(trackCamera(state, "sky", 1)!, 320, 180)[0]).toBe(270);
    expect(at(trackCamera(state, "grass", 1)!, 320, 180)[0]).toBe(-80);
  });

  it("leaves a track without a depth with the camera's own matrix, the one it always had", () => {
    const state = deep({ x: 100, y: 50, zoom: 3, rotation: 30 });
    const whole = cameraMatrix({ x: 100, y: 50, zoom: 3, rotation: 30 }, COMP);
    expect(trackCamera(state, "hero", 1)).toEqual(whole);
    expect(trackCamera(state, "hero", 1)).toBe(cameraAt(state, 1));
    // A file whose tracks write no depth plans as it did: the same ops, matrix for matrix.
    const flat = (camera: boolean) =>
      makeState({
        tracks,
        ...(camera ? { camera: { tracks: ["main", "cards"], props: { x: 100, zoom: 2, rotation: 10 } } } : {}),
      });
    const plan = buildFramePlan(flat(true), 1);
    const view = cameraMatrix({ x: 100, y: 0, zoom: 2, rotation: 10 }, COMP);
    const plain = buildFramePlan(flat(false), 1);
    const talk = (p: typeof plan) => p.ops.find((o) => o.id === "talk")!;
    expect(at(talk(plan).matrix, 0, 0)).toEqual(at(view, ...at(talk(plain).matrix, 0, 0)));
  });

  it("is outside the camera's reach on a track the camera does not hold", () => {
    const state = makeState({ tracks: layers, camera: { tracks: ["town"], props: { x: 400 } } });
    expect(trackCamera(state, "sky", 1)).toBeNull();
    expect(at(trackCamera(state, "town", 1)!, 320, 180)).toEqual([120, 180]);
  });

  it("draws footage and an overlay on one track through the same view", () => {
    const mixed: TrackSpec = {
      id: "far",
      layout: "free",
      depth: 1,
      items: [{ ...clip("plate"), start: 0, duration: 4 }, shape("sign")],
    };
    const state = makeState({ tracks: [mixed], camera: { tracks: ["far"], props: { x: 200, zoom: 2 } } });
    const plain = makeState({ tracks: [{ ...mixed, depth: 0 }] });
    const view = trackCamera(state, "far", 1)!;
    expect(at(view, 320, 180)).toEqual([320 - 100 * 1.5, 180]);
    const footage = (s: typeof state) => buildFramePlan(s, 1).ops.find((o) => o.id === "plate")!.matrix;
    expect(at(footage(state), 10, 20)).toEqual(at(view, ...at(footage(plain), 10, 20)));
    const overlay = (s: typeof state) => overlayPlacement(s, "sign", 1)!.matrix;
    expect(at(overlay(state), 10, 20)).toEqual(at(view, ...at(overlay(plain), 10, 20)));
  });

  it("draws an overlay the canvas paints through its track's view", () => {
    // A shape with a blend is drawn on the canvas, not in the DOM.
    const blended = (depth: number): TrackSpec => ({
      id: "far",
      layout: "free",
      depth,
      items: [{ ...shape("sign"), props: { ...shape("sign").props, blend: "screen" } }],
    });
    const op = (depth: number) => {
      const state = makeState({ tracks: [blended(depth)], camera: { tracks: ["far"], props: { x: 200 } } });
      return buildFramePlan(state, 1).ops.find((o) => o.id === "sign")!;
    };
    // The op's matrix is where the overlay is placed: a quarter of the 200 px pan, against all of it.
    expect(at(op(0).matrix, 0, 0)).toEqual([-100, 0]);
    expect(at(op(3).matrix, 0, 0)).toEqual([50, 0]);
  });

  it("cuts a wipe in its own track's view", () => {
    const wipe: TrackSpec = {
      id: "main",
      depth: 3,
      items: [clip("a1"), { id: "x", kind: "transition", duration: 1, props: { type: "wipe" } }, clip("a2")],
    };
    const state = makeState({ tracks: [wipe], camera: { tracks: ["main"], props: { x: 40 } } });
    const op = buildFramePlan(state, 3.5).ops.find((o) => o.clip)!;
    expect(op.clipMatrix).toEqual(trackCamera(state, "main", 3.5));
    expect(at(op.clipMatrix!, 0, 0)).toEqual([-10, 0]);
  });

  it("gives overlayPlacement each track's own view", () => {
    const state = deep({ x: 400, zoom: 2 });
    const views = ids.map((id) => overlayPlacement(state, `${id}-card`, 1)!.view);
    expect(views.map((v) => [v.a, v.b, v.c, v.d])).toEqual(FACTORS.map((f) => [1 + f, 0, 0, 1 + f]));
    // The card's top left corner, drawn at (100, 0), through each track's view.
    const corners = ids.map((id) => at(overlayPlacement(state, `${id}-card`, 1)!.matrix, 0, 0));
    expect(corners).toEqual(FACTORS.map((f) => [320 + (1 + f) * (100 - 320 - 400 * f), 180 + (1 + f) * (0 - 180)]));
  });

  it("places a follower by its own track's view, over the space of the one it follows", () => {
    // The tag follows the far card from the camera's own plane: its space is the card's box before the camera.
    const tag: TrackSpec = {
      id: "tags",
      layout: "free",
      items: [
        {
          id: "tag",
          kind: "shape",
          start: 0,
          duration: 4,
          props: { type: "rectangle", fill: "#ffffff", follow: "sky-card", width: 20, height: 20, box: { x: 0, y: 0 } },
        },
      ],
    };
    const state = deep({ x: 400 }, [tag]);
    const space = spaceOf(state, state.items.get("tag")!, 1);
    expect(at(space.matrix, 0, 0)).toEqual([100, 0]);
    // The card it follows moved 100 px (a quarter of the pan); the tag, on a track with no depth, moved all 400.
    expect(at(overlayPlacement(state, "sky-card", 1)!.matrix, 0, 0)).toEqual([0, 0]);
    expect(at(overlayPlacement(state, "tag", 1)!.matrix, 0, 0)).toEqual([-300, 0]);
  });

  it("moves each overlay in the DOM by its track's share of the pan", async () => {
    const transformOf = (root: Element, id: string): string =>
      (root.querySelector(`[data-el="${id}"]`) as HTMLElement).style.transform;
    const m = await mountPlayer(deep({ x: 80 }));
    await m.seek(1);
    expect(ids.map((id) => transformOf(m.container, `${id}-card`))).toEqual([
      "matrix(1, 0, 0, 1, 80, 0)",
      "matrix(1, 0, 0, 1, 60, 0)",
      "matrix(1, 0, 0, 1, 20, 0)",
      "matrix(1, 0, 0, 1, -60, 0)",
    ]);
    await m.unmount();
  });
});

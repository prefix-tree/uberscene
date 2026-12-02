import { overlayPlacement } from "@uberscene/player/engine";
import { type ActionInput, buildSourceIndex, collectModule, Executor, foldToSource, loadModule } from "@uberscene/sdk";

import {
  apply,
  boxNow,
  compositionPoint,
  contentRect,
  cornersOf,
  dragEdit,
  gripsOf,
  type Matrix,
  movedBox,
  type Placed,
  previewMatrix,
  rotateDrag,
  scaleDrag,
  throughView,
  valuesNow,
} from "../registry/editor/handles-math";

const NAME = 7;

const file = (fps = "30") => `import { Camera, Composition, Shape, Title, Track } from "@uberscene/kit";
const SIZE = ${NAME};
export default function Video() {
  return (
    <Composition fps={${fps}} width={640} height={360}>
      <Track id="plain" layout="free">
        <Shape id="card" type="rectangle" start={0} duration={4} width={100} height={50} fill="#fff" />
        <Shape id="placed" type="rectangle" start={0} duration={4} width={100} height={50} fill="#fff"
          box={{ x: 200, y: 100, origin: "center" }} transform={{ rotation: 30, scale: 2 }} />
        <Shape id="moving" type="rectangle" start={1} duration={3} width={100} height={50} fill="#fff"
          box={{ x: [{ at: 0, value: 100 }, { at: 2, value: 300 }], y: 80 }} />
        <Shape id="wiggly" type="rectangle" start={0} duration={4} width={100} height={50} fill="#fff"
          transform={{ rotation: { type: "wiggle", amount: 2 } }} />
        <Shape id="named" type="rectangle" start={0} duration={4} width={SIZE} height={50} fill="#fff"
          box={{ x: SIZE, y: 10 }} />
      </Track>
      <Camera id="cam" zoom={2} rotation={30} x={20}>
        <Track id="seen" layout="free">
          <Shape id="filmed" type="rectangle" start={0} duration={4} width={100} height={50} fill="#fff" />
        </Track>
      </Camera>
    </Composition>
  );
}
`;

const open = (fps?: string) => {
  const text = file(fps);
  return {
    text,
    executor: new Executor({
      tree: collectModule(loadModule(text) as never, {}, { index: buildSourceIndex(text) }),
      manifest: { assets: {} },
    }),
  };
};
const placedOf = (e: Executor, id: string, t: number): Placed => overlayPlacement(e.state(), id, t)!;
const close = (p: { x: number; y: number }, x: number, y: number, digits = 6) => {
  expect(p.x).toBeCloseTo(x, digits);
  expect(p.y).toBeCloseTo(y, digits);
};

describe("the pointer in the composition", () => {
  it("is the client point over the picture, divided by the scale the player draws at", () => {
    close(compositionPoint(420, 190, { left: 100, top: 30, width: 320 }, 640), 640, 320);
  });
});

describe("a move under a camera", () => {
  it("gives the element's own delta: the camera's zoom and turn undone", () => {
    const { executor } = open();
    const p = placedOf(executor, "filmed", 1);
    // The camera zooms twice, so its view's linear part is not the identity.
    expect(Math.hypot(p.view.a, p.view.b)).toBeCloseTo(2, 9);
    const own = { x: 13, y: -7 };
    const screen = apply(p.view, own);
    close(throughView(p.view, screen.x, screen.y), 13, -7);
  });

  it("moves the drawn box by the screen delta once the box is written", () => {
    const { executor } = open();
    const id = "filmed";
    const p = placedOf(executor, id, 1);
    const now = valuesNow(executor.state(), id, 1, p);
    const to = movedBox(p, now.box, 40, 20);
    const edit = dragEdit(
      executor.state(),
      id,
      1,
      [
        { path: "box.x", from: now.box.x, to: to.x },
        { path: "box.y", from: now.box.y, to: to.y },
      ],
      false,
    )!;
    expect(executor.execute(edit).ok).toBe(true);
    const after = placedOf(executor, id, 1);
    // Whole pixels in the element's numbers: under a zoom of 2 that is within a pixel on screen.
    expect(Math.abs(after.matrix.e - p.matrix.e - 40)).toBeLessThan(2);
    expect(Math.abs(after.matrix.f - p.matrix.f - 20)).toBeLessThan(2);
  });
});

describe("moving a box", () => {
  it("writes the place an unwritten box is drawn at, its origin kept", () => {
    const { executor, text } = open();
    const p = placedOf(executor, "card", 1);
    const now = valuesNow(executor.state(), "card", 1, p);
    // Centred, origin top left: half the frame less half the box.
    close(now.box, 320 - 50, 180 - 25);
    const to = movedBox(p, now.box, 30, -10);
    expect(to).toEqual({ x: 300, y: 145 });
    const edit = dragEdit(
      executor.state(),
      "card",
      1,
      [
        { path: "box.x", from: now.box.x, to: to.x },
        { path: "box.y", from: now.box.y, to: to.y },
      ],
      false,
    );
    expect(edit).toEqual({ type: "box/update", params: { id: "card", box: { x: 300, y: 145 } } });
    executor.execute(edit!);
    expect(foldToSource(text, executor.log(), executor.state()).text).toContain("box={{ x: 300, y: 145 }}");
    // Drawn where it was, moved by the drag.
    const after = placedOf(executor, "card", 1);
    expect(after.matrix.e - p.matrix.e).toBeCloseTo(30, 6);
    expect(after.matrix.f - p.matrix.f).toBeCloseTo(-10, 6);
  });

  it("reads a centred origin, and a written number, as they are", () => {
    const p: Placed = {
      rect: { w: 100, h: 50 },
      matrix: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
      view: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
      frame: { width: 640, height: 360 },
    };
    close(boxNow(p, { origin: "center" }), 320, 180);
    close(boxNow(p, { x: 12, origin: "bottomRight" }), 12, 180 + 25);
    close(boxNow(p, { width: 200 }), 220, 130);
    close(boxNow(p, { x: 5 }, { x: 77 }), 77, 155);
  });

  it("keys a keyed axis at the playhead, whatever auto-key says, and writes the other as a number", () => {
    const { executor } = open();
    const p = placedOf(executor, "moving", 2);
    const now = valuesNow(executor.state(), "moving", 2, p);
    // One second into it, halfway between its keys.
    close(now.box, 200, 80);
    const edit = dragEdit(
      executor.state(),
      "moving",
      2,
      [
        { path: "box.x", from: 200, to: 250 },
        { path: "box.y", from: 80, to: 90 },
      ],
      false,
    );
    expect(edit).toEqual({
      type: "batch/apply",
      params: {
        actions: [
          { type: "box/update", params: { id: "moving", box: { y: 90 } } },
          { type: "key/add", params: { id: "moving", path: "box.x", at: 1, value: 250 } },
        ],
      },
    });
    expect(executor.execute(edit!).ok).toBe(true);
  });
});

describe("scaling and turning about the anchor", () => {
  const unit: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  // A 100×50 box at (100, 100), turned 90° clockwise about its centre (150, 125).
  const turned: Placed = {
    rect: { w: 100, h: 50 },
    matrix: { a: 0, b: 1, c: -1, d: 0, e: 175, f: 75 },
    view: unit,
    frame: { width: 640, height: 360 },
  };
  const centre = { x: 0.5, y: 0.5 };

  it("grows uniformly by the pointer's distance from the anchor, the element's turn not counting", () => {
    const [, topRight] = cornersOf(turned);
    close(topRight, 175, 175);
    // Twice as far from the centre (150, 125).
    expect(scaleDrag(turned, centre, { x: 1, y: 1 }, topRight, { x: 200, y: 225 }, false)).toEqual({ x: 2, y: 2 });
  });

  it("with Shift, scales only the axis the drag stretches", () => {
    const [, topRight] = cornersOf(turned);
    // Down the screen is along the turned box's own x: its corner, 50 from the anchor that way, goes to 100.
    const s = scaleDrag(turned, centre, { x: 1, y: 1 }, topRight, { x: 175, y: 225 }, true);
    expect(s).toEqual({ x: 2, y: 1 });
  });

  it("previews the scale where the edit puts it", () => {
    const m = previewMatrix(turned, centre, { kind: "scale", from: { x: 1, y: 1 }, to: { x: 2, y: 2 } });
    close(apply(m, { x: 50, y: 25 }), 150, 125);
    close(apply(m, { x: 100, y: 0 }), 200, 225);
  });

  it("turns by the angle swept about the anchor, Shift on 15°", () => {
    const p: Placed = { ...turned, matrix: { a: 1, b: 0, c: 0, d: 1, e: 100, f: 100 } };
    // The anchor is at (150, 125); from straight above it to straight right of it is a quarter clockwise.
    expect(rotateDrag(p, centre, 10, { x: 150, y: 25 }, { x: 250, y: 125 }, false)).toBe(100);
    expect(rotateDrag(p, centre, 0, { x: 150, y: 25 }, { x: 250, y: 115 }, false)).toBeCloseTo(84.29, 2);
    expect(rotateDrag(p, centre, 0, { x: 150, y: 25 }, { x: 250, y: 115 }, true)).toBe(90);
    expect(rotateDrag(p, centre, 0, { x: 150, y: 25 }, { x: 140, y: 25 }, true)).toBe(0);
    // A mirrored view turns the other way on screen.
    const mirrored = { ...p, view: { ...unit, a: -1 } };
    expect(rotateDrag(mirrored, centre, 0, { x: 150, y: 25 }, { x: 250, y: 125 }, false)).toBe(-90);
  });

  it("previews a turn about the anchor of a scaled element", () => {
    const { executor } = open();
    const p = placedOf(executor, "placed", 1);
    const now = valuesNow(executor.state(), "placed", 1, p);
    expect(now.scale).toEqual({ x: 2, y: 2 });
    expect(now.rotation).toBe(30);
    const preview = previewMatrix(p, now.anchor, { kind: "rotate", by: 15, scale: now.scale });
    executor.execute(
      dragEdit(executor.state(), "placed", 1, [{ path: "transform.rotation", from: 30, to: 45 }], false)!,
    );
    const after = placedOf(executor, "placed", 1).matrix;
    for (const k of ["a", "b", "c", "d", "e", "f"] as const) expect(preview[k]).toBeCloseTo(after[k], 6);
  });

  it("writes a uniform scale as one number, and one axis as both", () => {
    const { executor } = open();
    const scale = (x: number, y: number) =>
      dragEdit(
        executor.state(),
        "placed",
        1,
        [
          { path: "transform.scale.x", from: 2, to: x },
          { path: "transform.scale.y", from: 2, to: y },
        ],
        false,
      );
    expect(scale(3, 3)).toEqual({ type: "transform/update", params: { id: "placed", transform: { scale: 3 } } });
    expect(scale(3, 2)).toEqual({
      type: "transform/update",
      params: { id: "placed", transform: { scale: { x: 3, y: 2 } } },
    });
  });
});

describe("auto-key", () => {
  it("writes a key on the playhead's frame, the value before it kept by a key at 0", () => {
    const { executor, text } = open();
    const edit = dragEdit(
      executor.state(),
      "placed",
      1.01,
      [
        { path: "transform.scale.x", from: 2, to: 3 },
        { path: "transform.scale.y", from: 2, to: 3 },
      ],
      true,
    )!;
    const keys = (edit.params as { actions: ActionInput[] }).actions;
    expect(keys.map((a) => [a.type, (a.params as { path: string }).path, (a.params as { at: number }).at])).toEqual([
      ["key/add", "transform.scale.x", 0],
      ["key/add", "transform.scale.x", 1],
      ["key/add", "transform.scale.y", 0],
      ["key/add", "transform.scale.y", 1],
    ]);
    expect(executor.execute(edit).ok).toBe(true);
    const out = foldToSource(text, executor.log(), executor.state()).text;
    expect(out).toMatch(/x: \[\{ at: 0, value: 2 \}, \{ at: 1, value: 3 \}\]/);
  });

  it.each([
    ["24", 1.02, 1],
    ['"29.97"', 1.02, (31 * 1001) / 30000],
    ["30", 1.01, 1],
    ["30", 1.02, 31 / 30],
  ])("puts the key on a frame at %s fps", (fps, t, at) => {
    const { executor } = open(fps);
    const edit = dragEdit(executor.state(), "placed", t, [{ path: "transform.rotation", from: 30, to: 40 }], true)!;
    expect(edit.type).toBe("key/add");
    expect((edit.params as { at: number }).at).toBeCloseTo(at, 9);
  });

  it("is nothing for a drag that changes nothing", () => {
    const { executor } = open();
    expect(dragEdit(executor.state(), "placed", 1, [{ path: "box.x", from: 200, to: 200 }], true)).toBeNull();
  });
});

describe("the grips an element shows", () => {
  it("are all three on a plain shape", () => {
    const { executor } = open();
    expect(gripsOf(executor.state(), "card")).toEqual({ move: true, scale: true, rotate: true });
  });

  it("leave out a turn a generator drives", () => {
    const { executor } = open();
    expect(gripsOf(executor.state(), "wiggly")).toEqual({ move: true, scale: true, rotate: false });
  });

  it("leave out a box written as code", () => {
    const { executor } = open();
    expect(gripsOf(executor.state(), "named").move).toBe(false);
  });
});

describe("the frame around what is drawn", () => {
  // A box 400×200 at (100, 50), turned 30° and scaled 1.5 about (300, 150): the matrix the player draws it with.
  const r = (30 * Math.PI) / 180;
  const k = 1.5;
  const lin = { a: k * Math.cos(r), b: k * Math.sin(r), c: -k * Math.sin(r), d: k * Math.cos(r) };
  const turned: Matrix = {
    ...lin,
    e: 300 - (lin.a * 200 + lin.c * 100),
    f: 150 - (lin.b * 200 + lin.d * 100),
  };
  const words = { x: 120, y: 80, w: 160, h: 40 };
  /** The upright box the page measures around a rectangle of the element's own pixels drawn through `m`. */
  const upright = (m: Matrix, q: typeof words) => {
    const pts = [
      apply(m, { x: q.x, y: q.y }),
      apply(m, { x: q.x + q.w, y: q.y }),
      apply(m, { x: q.x, y: q.y + q.h }),
      apply(m, { x: q.x + q.w, y: q.y + q.h }),
    ];
    const xs = pts.map((p) => p.x),
      ys = pts.map((p) => p.y);
    return {
      x: Math.min(...xs),
      y: Math.min(...ys),
      w: Math.max(...xs) - Math.min(...xs),
      h: Math.max(...ys) - Math.min(...ys),
    };
  };
  const placed: Placed = {
    rect: { w: 400, h: 200 },
    matrix: turned,
    view: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
    frame: { width: 640, height: 360 },
  };

  it("turns the measured upright box back into the content's own rectangle", () => {
    const rect = contentRect([upright(turned, words)], turned)!;
    for (const key of ["x", "y", "w", "h"] as const) expect(rect[key]).toBeCloseTo(words[key], 6);
  });

  it("joins the lines of a text, and is null when nothing was measured", () => {
    const second = { x: 150, y: 120, w: 100, h: 40 };
    const rect = contentRect([upright(turned, words), upright(turned, second), { x: 0, y: 0, w: 0, h: 0 }], turned)!;
    expect(rect.x).toBeCloseTo(120, 6);
    expect(rect.y).toBeCloseTo(80, 6);
    expect(rect.w).toBeCloseTo(160, 6);
    expect(rect.h).toBeCloseTo(80, 6);
    expect(contentRect([], turned)).toBeNull();
  });

  it("maps the content's corners through the element's matrix, as its box's are", () => {
    const corners = cornersOf(placed, turned, words);
    close(corners[0], apply(turned, { x: 120, y: 80 }).x, apply(turned, { x: 120, y: 80 }).y);
    close(corners[2], apply(turned, { x: 280, y: 120 }).x, apply(turned, { x: 280, y: 120 }).y);
    // Left out, the rectangle is the whole box.
    close(cornersOf(placed)[2], apply(turned, { x: 400, y: 200 }).x, apply(turned, { x: 400, y: 200 }).y);
  });

  it("follows a drag's preview: the content turned about the box's anchor", () => {
    const preview = previewMatrix(placed, { x: 0.5, y: 0.5 }, { kind: "rotate", by: 60, scale: { x: k, y: k } });
    const [topLeft] = cornersOf(placed, preview, words);
    // A further 60° about the anchor (300, 150) on screen: the content's top left turns with it.
    const before = apply(turned, { x: 120, y: 80 });
    const t = (60 * Math.PI) / 180;
    const dx = before.x - 300,
      dy = before.y - 150;
    close(topLeft, 300 + dx * Math.cos(t) - dy * Math.sin(t), 150 + dx * Math.sin(t) + dy * Math.cos(t));
  });

  it("near a turn of 45° takes the measured box's corners back, which still holds the content", () => {
    const q = (45 * Math.PI) / 180;
    const m: Matrix = { a: Math.cos(q), b: Math.sin(q), c: -Math.sin(q), d: Math.cos(q), e: 300, f: 0 };
    const rect = contentRect([upright(m, words)], m)!;
    expect(rect.x).toBeLessThanOrEqual(words.x + 1e-6);
    expect(rect.y).toBeLessThanOrEqual(words.y + 1e-6);
    expect(rect.x + rect.w).toBeGreaterThanOrEqual(words.x + words.w - 1e-6);
    expect(rect.y + rect.h).toBeGreaterThanOrEqual(words.y + words.h - 1e-6);
  });
});

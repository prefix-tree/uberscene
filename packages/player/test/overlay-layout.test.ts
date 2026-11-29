import { layoutStyle, type OverlayLayout } from "../src/overlays/layout";
import { layoutRect, type Matrix2D } from "./internal";

const still = (matrix: Matrix2D, w: number, h: number): OverlayLayout => ({
  rect: { w, h },
  matrix,
  opacity: 1,
  filter: null,
  blend: null,
  borderRadius: 0,
  clip: null,
  draw: null,
});

describe("layoutStyle", () => {
  // Chrome paints a box's edges on whole pixels of its transformed space: a box 290.333 high moved by a transform of
  // 589.667 was painted from 589.667 to 879.667, and the frame's last row showed a third of what is behind it.
  it("moves by whole pixels in the transform and lays out the fraction, so a bar on the bottom edge reaches it", () => {
    const l = layoutRect(
      { width: 1080, height: 880 },
      { width: 1080, height: 290.333 },
      "none",
      {},
      {
        x: 0,
        y: 880,
        origin: "bottomLeft",
      },
    );
    const s = layoutStyle(still(l.matrix, l.rect.w, l.rect.h));
    expect(s.transform).toBe("matrix(1, 0, 0, 1, 0, 589)");
    expect(s.left).toBe(0);
    expect(s.top).toBeCloseTo(0.667, 6);
    expect(s.height).toBe(290.333);
    // The box still ends on the frame's edge.
    expect(589 + (s.top as number) + (s.height as number)).toBeCloseTo(880, 6);
  });

  it("leaves whole-pixel moves in the transform, also with float noise", () => {
    const s = layoutStyle(still({ a: 1, b: 0, c: 0, d: 1, e: 914.99999999997, f: 490 }, 100, 100));
    expect(s.transform).toBe("matrix(1, 0, 0, 1, 915, 490)");
    expect(s.left).toBe(0);
    expect(s.top).toBe(0);
  });

  it("splits a negative move and keeps the rest of the matrix", () => {
    const s = layoutStyle(still({ a: 0, b: 1, c: -1, d: 0, e: -10.25, f: 3.5 }, 100, 100));
    expect(s.transform).toBe("matrix(0, 1, -1, 0, -11, 3)");
    expect(s.left).toBe(0.75);
    expect(s.top).toBe(0.5);
  });
});

import { describe, expect, it } from "vitest";

import { blendFor, curveAt, formatColor, fromOklab, mixColor, parseColor, toOklab } from "../src/schema";

describe("parseColor", () => {
  it("reads hex, rgb, hsl, names and transparent", () => {
    expect(parseColor("#f00")).toEqual({ r: 1, g: 0, b: 0, a: 1 });
    expect(parseColor("#ff000080")?.a).toBeCloseTo(128 / 255, 6);
    expect(parseColor("rgb(0, 255, 0)")).toEqual({ r: 0, g: 1, b: 0, a: 1 });
    expect(parseColor("rgba(0, 0, 255, 0.5)")).toEqual({ r: 0, g: 0, b: 1, a: 0.5 });
    expect(parseColor("rgb(0 0 255 / 25%)")).toEqual({ r: 0, g: 0, b: 1, a: 0.25 });
    expect(formatColor(parseColor("hsl(120, 100%, 50%)")!)).toBe("#00ff00");
    expect(formatColor(parseColor("Tomato")!)).toBe("#ff6347");
    expect(parseColor("transparent")).toEqual({ r: 0, g: 0, b: 0, a: 0 });
  });

  it("gives null for what it cannot read", () => {
    for (const s of ["$primary", "#12", "rgb(1, 2)", "linear-gradient(red, blue)", "nope"])
      expect(parseColor(s)).toBe(null);
  });
});

describe("OKLab", () => {
  it("round-trips sRGB", () => {
    for (const hex of ["#000000", "#ffffff", "#ff3b30", "#0d2cf5", "#7fff00"])
      expect(formatColor(fromOklab(toOklab(parseColor(hex)!)))).toBe(hex);
  });

  it("puts white at lightness 1 and black at 0", () => {
    expect(toOklab(parseColor("#fff")!).l).toBeCloseTo(1, 4);
    expect(toOklab(parseColor("#000")!).l).toBeCloseTo(0, 6);
  });
});

describe("mixColor", () => {
  it("gives the ends at 0 and 1", () => {
    expect(mixColor("#ff0000", "#0000ff", 0)).toBe("#ff0000");
    expect(mixColor("#ff0000", "#0000ff", 1)).toBe("#0000ff");
  });

  it("passes red to blue through a clear purple, brighter than the sRGB mid-point", () => {
    const mid = mixColor("#ff0000", "#0000ff", 0.5)!;
    expect(mid).toBe("#8c53a2");
    expect(toOklab(parseColor(mid)!).l).toBeGreaterThan(toOklab(parseColor("#800080")!).l);
  });

  it("fades to transparent keeping its hue, not through black", () => {
    const half = parseColor(mixColor("#ff0000", "transparent", 0.5)!)!;
    expect(half.a).toBeCloseTo(0.5, 3);
    expect(half.r).toBeCloseTo(1, 2);
    expect(half.g + half.b).toBeLessThan(0.01);
  });

  it("is null when either end cannot be read", () => {
    expect(mixColor("$primary", "#fff", 0.5)).toBe(null);
  });
});

describe("curveAt with a blend", () => {
  const keys = (a: unknown, b: unknown) => [
    { at: 0, value: a },
    { at: 2, value: b },
  ];

  it("moves colours as colours, and steps one it cannot read", () => {
    expect(curveAt(keys("#ff0000", "#0000ff"), 1, undefined, "color")).toBe("#8c53a2");
    expect(curveAt(keys("$nope", "#0000ff"), 1, undefined, "color")).toBe("$nope");
    // As numbers, two strings step: the default is unchanged.
    expect(curveAt(keys("#ff0000", "#0000ff"), 1)).toBe("#ff0000");
  });

  it("moves points of one count point by point", () => {
    const a = [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ];
    const b = [
      { x: 2, y: 0 },
      { x: 1, y: 3 },
    ];
    expect(curveAt(keys(a, b), 1, undefined, "points")).toEqual([
      { x: 1, y: 0 },
      { x: 1, y: 2 },
    ]);
  });

  it("evens lists of different counts on the shorter one's longest sides, so they morph", () => {
    // A triangle into a square: the triangle's longest open side, (4, 0) to (4, 8), gains its midpoint.
    const triangle = [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 8 },
    ];
    const square = [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 4 },
      { x: 0, y: 4 },
    ];
    // At the start, the triangle with (4, 4) added on its side from (4, 0) to (4, 8): drawn the same.
    expect(curveAt(keys(triangle, square), 0.000001, () => 0, "points")).toEqual([
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 4 },
      { x: 4, y: 8 },
    ]);
    expect(curveAt(keys(triangle, square), 1, undefined, "points")).toEqual([
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 4 },
      { x: 2, y: 6 },
    ]);
    // Either way round, and the keys themselves stay as written.
    expect(curveAt(keys(square, triangle), 2, undefined, "points")).toBe(triangle);
    expect((curveAt(keys(square, triangle), 1, undefined, "points") as unknown[]).length).toBe(4);
    // One point spreads to as many as the other has.
    const two = [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ];
    expect(curveAt(keys(two, [{ x: 5, y: 5 }]), 1, undefined, "points")).toEqual([
      { x: 2.5, y: 2.5 },
      { x: 3, y: 3 },
    ]);
  });

  it("cuts the side back to the first point too when the outline is closed", () => {
    // A thin triangle whose longest side is the one that closes it, from (0, 8) back to (0, 0).
    const thin = [
      { x: 0, y: 0 },
      { x: 2, y: 4 },
      { x: 0, y: 8 },
    ];
    const four = [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 4 },
      { x: 0, y: 4 },
    ];
    const start = (blend: "points" | "outline") => curveAt(keys(thin, four), 0.000001, () => 0, blend);
    expect(start("outline")).toEqual([...thin, { x: 0, y: 4 }]);
    // Open, that side is not drawn, so a drawn side is cut instead.
    expect(start("points")).toEqual([thin[0], { x: 1, y: 2 }, thin[1], thin[2]]);
  });

  it("cuts a curved side on its curve, with handles that keep both halves where the line ran", () => {
    const arc = [
      { x: 0, y: 0, handleOut: { x: 0, y: 4 } },
      { x: 4, y: 0, handleIn: { x: 4, y: 4 } },
    ];
    const three = [
      { x: 0, y: 0 },
      { x: 2, y: 1 },
      { x: 4, y: 0 },
    ];
    expect(curveAt(keys(arc, three), 0.000001, () => 0, "points")).toEqual([
      { x: 0, y: 0, handleOut: { x: 0, y: 2 } },
      // The curve half way: (0,0) (0,4) (4,4) (4,0) at t = 0.5 is (2, 3).
      { x: 2, y: 3, handleIn: { x: 1, y: 3 }, handleOut: { x: 3, y: 3 } },
      { x: 4, y: 0, handleIn: { x: 4, y: 2 } },
    ]);
  });

  it("moves bezier handles with their points, a one-sided handle from its point", () => {
    const a = [
      { x: 0, y: 0, handleOut: { x: 2, y: 0 } },
      { x: 4, y: 0 },
    ];
    const b = [
      { x: 0, y: 2, handleOut: { x: 4, y: 2 } },
      { x: 4, y: 2, handleIn: { x: 2, y: 4 } },
    ];
    expect(curveAt(keys(a, b), 1, undefined, "points")).toEqual([
      { x: 0, y: 1, handleOut: { x: 3, y: 1 } },
      // No handleIn at the first key: it moves from the point itself, (4, 0).
      { x: 4, y: 1, handleIn: { x: 3, y: 2 } },
    ]);
    // A handle that is not a point steps the whole value.
    expect(curveAt(keys([{ x: 0, y: 0, handleIn: 3 }], [{ x: 1, y: 1 }]), 1, undefined, "points")).toEqual([
      { x: 0, y: 0, handleIn: 3 },
    ]);
  });

  it("is chosen by property", () => {
    expect(blendFor("shape.fill")).toBe("color");
    expect(blendFor("shape.stroke.color")).toBe("color");
    expect(blendFor("shape.points")).toBe("points");
    // A shape's points close as it draws them: a polygon unless `closed` is false, a path when it is true.
    expect(blendFor("shape.points", { type: "polygon" })).toBe("outline");
    expect(blendFor("shape.points", { type: "polygon", closed: false })).toBe("points");
    expect(blendFor("shape.points", { type: "path" })).toBe("points");
    expect(blendFor("shape.points", { type: "path", closed: true })).toBe("outline");
    // A mask's region is filled, so its outline is always closed.
    expect(blendFor("mask.path.points")).toBe("outline");
    expect(blendFor("shape.width")).toBe("number");
    expect(blendFor(undefined)).toBe("number");
  });
});

import { describe, expect, it } from "vitest";

import { depthFactor, depthView, KIT_ELEMENTS } from "../src/schema";

describe("a track's depth", () => {
  it("is a number on the track, 0 when the file writes none", () => {
    const schema = KIT_ELEMENTS.track.schema;
    expect(schema.parse({ id: "t" }).depth).toBe(0);
    expect(schema.parse({ id: "t", depth: 3 }).depth).toBe(3);
    expect(schema.parse({ id: "t", depth: -0.5 }).depth).toBe(-0.5);
    expect(schema.safeParse({ id: "t", depth: "far" }).success).toBe(false);
  });

  it("gives the part of the camera's move that reaches the track: 1 / (1 + depth)", () => {
    expect(depthFactor(0)).toBe(1);
    expect(depthFactor(undefined)).toBe(1);
    expect(depthFactor(1)).toBe(0.5);
    expect(depthFactor(3)).toBe(0.25);
    expect(depthFactor(-0.5)).toBe(2);
  });

  it("reads a depth at or behind the lens as the camera's own", () => {
    expect(depthFactor(-1)).toBe(1);
    expect(depthFactor(-4)).toBe(1);
    expect(depthFactor(Number.NaN)).toBe(1);
  });

  it("scales the pan and pulls the zoom toward 1", () => {
    const view = { x: 400, y: -80, zoom: 2, rotation: 30 };
    expect(depthView(view, 0.25)).toEqual({ x: 100, y: -20, zoom: 1.25, rotation: 30 });
    expect(depthView(view, 2)).toEqual({ x: 800, y: -160, zoom: 3, rotation: 30 });
    // The camera's own depth is the view itself, the same object.
    expect(depthView(view, 1)).toBe(view);
  });

  it("never turns a near track over under a camera pulled far back", () => {
    expect(depthView({ x: 0, y: 0, zoom: 0.2 }, 2).zoom).toBe(0.01);
  });
});

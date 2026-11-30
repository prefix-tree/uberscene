import { describe, expect, it } from "vitest";

import { generatorItemSchema } from "../src/jsx/schemas/children";
import {
  frameStartSeconds,
  generatedValue,
  generatorSeed,
  isGenerator,
  LOOP_MODE_MOVED,
  schemaFor,
  smoothNoise,
} from "../src/schema";

const flat = (v: number) => () => v;

describe("smooth noise", () => {
  it("stays between -1 and 1, and is the same for the same seed and place", () => {
    for (let i = 0; i < 2000; i++) {
      const v = smoothNoise(7, i * 0.137);
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(smoothNoise(7, 3.21)).toBe(smoothNoise(7, 3.21));
  });

  it("differs from one seed to another", () => {
    const a = Array.from({ length: 20 }, (_, i) => smoothNoise(1, i * 0.4));
    const b = Array.from({ length: 20 }, (_, i) => smoothNoise(2, i * 0.4));
    expect(a).not.toEqual(b);
  });

  it("moves a little from one frame to the next", () => {
    // At one wobble a second and 30 frames a second, no frame jumps by more than a fifth of the range.
    for (let f = 0; f < 600; f++)
      expect(Math.abs(smoothNoise(3, (f + 1) / 30) - smoothNoise(3, f / 30))).toBeLessThan(0.2);
  });

  it("wanders both ways, about nothing on average", () => {
    const values = Array.from({ length: 4000 }, (_, i) => smoothNoise(11, i * 0.05));
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    expect(Math.abs(mean)).toBeLessThan(0.1);
    expect(Math.max(...values)).toBeGreaterThan(0.4);
    expect(Math.min(...values)).toBeLessThan(-0.4);
  });
});

describe("a generated value", () => {
  it("a wiggle adds at most its amount to the base, and follows the base's keys", () => {
    const g = { type: "wiggle", amount: 2, frequency: 1.5, seed: 5 } as const;
    for (let t = 0; t < 20; t += 0.033) {
      const v = generatedValue(g, t, flat(10));
      expect(v).toBeGreaterThanOrEqual(8);
      expect(v).toBeLessThanOrEqual(12);
    }
    const ramp = (t: number) => t * 100;
    expect(generatedValue(g, 3, ramp) - 300).toBeCloseTo(generatedValue(g, 3, flat(0)), 10);
  });

  it("a wiggle with a higher frequency changes faster", () => {
    const travel = (frequency: number) => {
      let sum = 0;
      for (let f = 0; f < 300; f++)
        sum += Math.abs(
          generatedValue({ type: "wiggle", amount: 1, frequency, seed: 9 }, (f + 1) / 30, flat(0)) -
            generatedValue({ type: "wiggle", amount: 1, frequency, seed: 9 }, f / 30, flat(0)),
        );
      return sum;
    };
    expect(travel(3)).toBeGreaterThan(travel(0.5) * 2);
  });

  it("a drift adds its speed each second", () => {
    const g = { type: "drift", speed: 0.01 } as const;
    expect(generatedValue(g, 0, flat(1))).toBe(1);
    expect(generatedValue(g, 5, flat(1))).toBeCloseTo(1.05, 10);
  });

  it("a shift reads a wiggle and a drift at another moment of their own clock", () => {
    // What a value linked to another element's runs: that element's wobble, where this one's start stands in it.
    const wiggle = { type: "wiggle", amount: 3, frequency: 2, seed: 9 } as const;
    expect(generatedValue({ ...wiggle, shift: 0.75 }, 1, flat(0))).toBe(generatedValue(wiggle, 1.75, flat(0)));
    const drift = { type: "drift", speed: 2 } as const;
    expect(generatedValue({ ...drift, shift: 0.5 }, 1, flat(0))).toBe(3);
    // Before the other element's start, a drift has not begun.
    expect(generatedValue({ ...drift, shift: -2 }, 1, flat(0))).toBe(0);
    // The base is read at this element's time: its keys are already on its clock.
    expect(generatedValue({ ...drift, shift: 0.5 }, 1, (t) => t * 10)).toBe(13);
  });

  it("a loop plays its stretch of the base again, or back and forth", () => {
    // The base rises from 0 at 1 s to 10 at 3 s.
    const base = (t: number) => Math.max(0, Math.min(10, (t - 1) * 5));
    const normal = { type: "loop", span: [1, 3] } as const;
    expect(generatedValue(normal, 0.5, base)).toBe(0);
    expect(generatedValue(normal, 2, base)).toBe(5);
    expect(generatedValue(normal, 3.5, base)).toBe(2.5);
    expect(generatedValue(normal, 5.5, base)).toBe(2.5);
    const alternate = { type: "loop", span: [1, 3], direction: "alternate" } as const;
    expect(generatedValue(alternate, 2.5, base)).toBe(7.5);
    expect(generatedValue(alternate, 3.5, base)).toBe(7.5);
    expect(generatedValue(alternate, 4.5, base)).toBe(2.5);
    expect(generatedValue(alternate, 5.5, base)).toBe(2.5);
  });

  // Three keys, 0 at 0 s, 10 at 1 s, 40 at 2 s, played over [0, 2]: 30 frames a second, so each pass is 60 frames.
  const threeKeys = (t: number) => (t <= 0 ? 0 : t <= 1 ? t * 10 : t <= 2 ? 10 + (t - 1) * 30 : 40);
  const loop = (direction?: "normal" | "reverse" | "alternate" | "alternateReverse", iterationCount?: number) =>
    ({
      type: "loop",
      span: [0, 2],
      ...(direction ? { direction } : {}),
      ...(iterationCount !== undefined ? { iterationCount } : {}),
    }) as const;
  const at = (g: ReturnType<typeof loop>, frame: number) =>
    generatedValue(g, frameStartSeconds(frame, rate), threeKeys);
  const rate = { num: 30, den: 1 };

  it("each direction plays a three-key loop its own way, exact at every pass boundary", () => {
    // Frame:              0  15    30  45    59                60  75    90  105   120 (the start of the third pass)
    const frames = [0, 15, 30, 45, 60, 75, 90, 105, 120, 150];
    const forward = [0, 5, 10, 25, 0, 5, 10, 25, 0, 10];
    const backward = [40, 25, 10, 5, 40, 25, 10, 5, 40, 10];
    expect(frames.map((f) => at(loop(), f))).toEqual(forward);
    expect(frames.map((f) => at(loop("normal"), f))).toEqual(forward);
    expect(frames.map((f) => at(loop("reverse"), f))).toEqual(backward);
    // Alternate: forward, then backward from the end, then forward again.
    expect(frames.map((f) => at(loop("alternate"), f))).toEqual([0, 5, 10, 25, 40, 25, 10, 5, 0, 10]);
    // Alternate reverse: backward, then forward, then backward again.
    expect(frames.map((f) => at(loop("alternateReverse"), f))).toEqual([40, 25, 10, 5, 0, 5, 10, 25, 40, 10]);
    // The frame before a boundary is the last of its pass, never the first of the next.
    expect(at(loop(), 59)).toBeCloseTo(39, 9);
    expect(at(loop("reverse"), 59)).toBeCloseTo(1 / 3, 9);
    expect(at(loop("alternate"), 119)).toBeCloseTo(1 / 3, 9);
    expect(at(loop("alternateReverse"), 119)).toBeCloseTo(39, 9);
  });

  it("a loop that starts backward shows its last key before it starts", () => {
    expect(generatedValue(loop("reverse"), 0, threeKeys)).toBe(40);
    expect(generatedValue(loop("alternateReverse"), 0, threeKeys)).toBe(40);
    expect(generatedValue(loop("alternate"), 0, threeKeys)).toBe(0);
  });

  it("an iteration count holds where the last pass ended", () => {
    // Two passes take 4 s: from then on each holds the end of its second pass.
    for (const frame of [120, 121, 150, 600]) {
      expect(at(loop("normal", 2), frame)).toBe(40);
      expect(at(loop("reverse", 2), frame)).toBe(0);
      // Alternate's second pass runs backward, so it ends where it started.
      expect(at(loop("alternate", 2), frame)).toBe(0);
      expect(at(loop("alternateReverse", 2), frame)).toBe(40);
    }
    // Until then it plays as a loop without one.
    for (const frame of [0, 15, 45, 60, 90, 119])
      expect(at(loop("alternate", 2), frame)).toBe(at(loop("alternate"), frame));
    // A part of a pass: one and a half passes end halfway through the second.
    expect(at(loop("normal", 1.5), 90)).toBe(10);
    expect(at(loop("normal", 1.5), 300)).toBe(10);
    // One pass forward holds the last key.
    expect(at(loop("normal", 1), 60)).toBe(40);
  });
});

describe("a loop as a file writes it", () => {
  const schema = schemaFor("title", {}) as NonNullable<ReturnType<typeof schemaFor>>;
  const keys = [
    { at: 0, value: 0 },
    { at: 1, value: 30 },
  ];

  it("takes a direction and an iteration count", () => {
    const parsed = schema.safeParse({
      id: "t",
      transform: { rotation: { type: "loop", keys, direction: "alternateReverse", iterationCount: 3 } },
    });
    expect(parsed.success).toBe(true);
  });

  it("refuses the old mode, naming direction", () => {
    for (const mode of ["repeat", "pingpong"]) {
      const parsed = schema.safeParse({ id: "t", transform: { rotation: { type: "loop", keys, mode } } });
      expect(parsed.success).toBe(false);
      expect(JSON.stringify(parsed.error?.issues)).toContain("`mode` is now `direction`");
    }
    const item = generatorItemSchema.safeParse({
      property: "transform.rotation",
      type: "loop",
      span: [0, 1],
      mode: "pingpong",
    });
    expect(item.error?.issues.map((i) => i.message)).toEqual([LOOP_MODE_MOVED]);
  });

  it("refuses a direction it does not know and an iteration count of none", () => {
    const loop = (extra: object) =>
      schema.safeParse({ id: "t", transform: { rotation: { type: "loop", keys, ...extra } } }).success;
    expect(loop({ direction: "pingpong" })).toBe(false);
    expect(loop({ iterationCount: 0 })).toBe(false);
    expect(loop({ iterationCount: -1 })).toBe(false);
  });
});

describe("telling a generator from a value", () => {
  it("is an object whose type names one", () => {
    expect(isGenerator({ type: "wiggle", amount: 1 })).toBe(true);
    expect(isGenerator({ type: "blur", radius: 3 })).toBe(false);
    expect(isGenerator([{ at: 0, value: 1 }])).toBe(false);
    expect(isGenerator(3)).toBe(false);
    expect(isGenerator({ x: 1, y: 2 })).toBe(false);
  });

  it("seeds from the element and the prop, so no two wobble alike", () => {
    expect(generatorSeed("card", "transform.rotation")).toBe(generatorSeed("card", "transform.rotation"));
    expect(generatorSeed("card", "transform.rotation")).not.toBe(generatorSeed("card2", "transform.rotation"));
    expect(generatorSeed("card", "transform.rotation")).not.toBe(generatorSeed("card", "box.x"));
  });
});

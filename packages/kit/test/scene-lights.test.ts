import { describe, expect, it } from "vitest";

import { LIGHT_SCHEMAS, LIGHT_TYPES, lightProblems, type Stage, stageAt, stageValueAt } from "../src/index";
import { mixColor, parseColor } from "../src/schema";

describe("a light's channels", () => {
  it("each type takes its own channels, as constants or keys", () => {
    expect(LIGHT_TYPES).toEqual(["ambient", "directional", "point", "spot"]);
    expect(LIGHT_SCHEMAS.ambient.safeParse({ type: "ambient", color: "#406080", intensity: 0.4 }).success).toBe(true);
    expect(
      LIGHT_SCHEMAS.directional.safeParse({
        type: "directional",
        position: [5, 10, 3],
        lookAt: [0, 0, 0],
        intensity: [
          { at: 0, value: 0.2 },
          { at: "dawn", value: 2.5, easing: "easeOut" },
        ],
      }).success,
    ).toBe(true);
    expect(
      LIGHT_SCHEMAS.point.safeParse({ type: "point", position: [0, 1, 0], color: "#ffcc88", distance: 6, decay: 2 })
        .success,
    ).toBe(true);
    expect(
      LIGHT_SCHEMAS.spot.safeParse({ type: "spot", position: [2, 4, 2], angle: 25, penumbra: 0.3, visible: true })
        .success,
    ).toBe(true);
  });

  it("refuses a channel the type does not take, and a value of the wrong shape", () => {
    expect(LIGHT_SCHEMAS.ambient.safeParse({ type: "ambient", position: [0, 1, 0] }).success).toBe(false);
    expect(LIGHT_SCHEMAS.point.safeParse({ type: "point", angle: 20 }).success).toBe(false);
    expect(LIGHT_SCHEMAS.spot.safeParse({ type: "spot", angle: 120 }).success).toBe(false);
    expect(LIGHT_SCHEMAS.spot.safeParse({ type: "spot", color: "warm" }).success).toBe(false);
  });
});

describe("lightProblems", () => {
  const problems = (stage: Stage) =>
    lightProblems(stage).map((p) => `${p.light}${p.channel ? `.${p.channel}` : ""}: ${p.message}`);

  it("has nothing to say of good lights, or of entries that are not lights", () => {
    expect(
      lightProblems({
        camera: { position: [0, 2, 8], fov: 40 },
        table: { position: [0, 0, 0], color: "anything the code reads" },
        sun: {
          type: "directional",
          intensity: [
            { at: 0, value: 1 },
            { at: 2, value: 3 },
          ],
        },
      }),
    ).toEqual([]);
  });

  it("names an unknown type, and the types there are", () => {
    expect(problems({ lamp: { type: "hemisphere" } })).toEqual([
      'lamp.type: no light type "hemisphere"; use one of "ambient", "directional", "point", "spot"',
    ]);
  });

  it("names a channel the type does not take, and the ones it does", () => {
    expect(problems({ fill: { type: "ambient", position: [0, 1, 0] } })).toEqual([
      'fill.position: an ambient light has no "position"; it takes color, intensity, visible',
    ]);
  });

  it("names a value of the wrong shape, constant or keyed", () => {
    expect(problems({ lamp: { type: "point", intensity: "bright", position: [0, 1] } })).toEqual([
      "lamp.intensity: lamp.intensity is a number, 0 or more, or keys of one",
      "lamp.position: lamp.position is a point [x, y, z] in metres, or keys of one",
    ]);
    expect(problems({ sun: { type: "directional", color: [{ at: 0, value: 3 }] } })).toEqual([
      'sun.color: sun.color is a colour as CSS writes it ("#ffcc88"), or keys of one',
    ]);
  });

  it("refuses a keyed type, and a light named camera", () => {
    expect(problems({ sun: { type: [{ at: 0, value: "point" }] } })[0]).toContain("a light's type is constant");
    expect(problems({ camera: { type: "spot" } })[0]).toContain('"camera" is the camera, not a light');
  });
});

describe("a staged colour", () => {
  const keys = [
    { at: 0, value: "#ff0000" },
    { at: 2, value: "#0000ff" },
  ];

  it("blends through OKLab on a `color` channel, not as sRGB numbers", () => {
    const mid = stageAt({ lamp: { type: "point", color: keys } }, 1).lamp!.color as string;
    expect(mid).toBe(mixColor("#ff0000", "#0000ff", 0.5));
    // A plain sRGB mix of red and blue is #800080, darker and muddier than the OKLab midpoint.
    expect(mid).not.toBe("#800080");
    const lab = parseColor(mid)!;
    expect(lab.r + lab.g + lab.b).toBeGreaterThan((0x80 * 2) / 255);
    expect(stageValueAt(keys, 1, {}, "color")).toBe(mid);
  });

  it("leaves numbers and points as before", () => {
    const stage = {
      sun: {
        type: "directional",
        intensity: [
          { at: 0, value: 1 },
          { at: 2, value: 3 },
        ],
      },
      box: {
        position: [
          { at: 0, value: [0, 0, 0] },
          { at: 2, value: [2, 4, 6] },
        ],
      },
    };
    expect(stageAt(stage, 1)).toEqual({
      sun: { type: "directional", intensity: 2 },
      box: { position: [1, 2, 3] },
    });
  });
});

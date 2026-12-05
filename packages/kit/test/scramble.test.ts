import { isValidElement } from "react";

import { ScrambleText } from "../src/components/scramble-text";
import { titleSchema } from "../src/elements/title/schema";
import { SCRAMBLE_DEFAULTS, scrambleAt, scrambleLetters, scrambleSettleSeconds } from "../src/elements/title/scramble";
import { Title } from "../src/jsx/elements";

const title = (animation: Record<string, unknown>) =>
  titleSchema.safeParse({ id: "t", start: 0, duration: 2, animation });

describe("a title's scramble animation", () => {
  it("takes glyphs, step and seed beside in and stagger", () => {
    const parsed = title({ type: "scramble", in: 0.25, stagger: 0.12, step: 1 / 15, glyphs: "AB#", seed: 7 });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.animation).toMatchObject({ type: "scramble", glyphs: "AB#", seed: 7, step: 1 / 15 });
  });

  it("refuses glyphs, step or seed on another animation, naming them", () => {
    const parsed = title({ type: "fade", glyphs: "AB", seed: 2 });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe(
      'glyphs, seed are read only by a scramble; this animation is "fade": remove them or set type "scramble"',
    );
    expect(title({ type: "typewriter", step: 0.1 }).error?.issues[0]?.path).toEqual(["animation", "step"]);
  });

  it("refuses an empty glyph set, a step of 0 and a seed that is not whole", () => {
    expect(title({ type: "scramble", glyphs: "" }).success).toBe(false);
    expect(title({ type: "scramble", step: 0 }).success).toBe(false);
    expect(title({ type: "scramble", seed: 1.5 }).success).toBe(false);
  });
});

describe("scrambleAt", () => {
  const anim = { in: 0.25, stagger: 0.12, step: 1 / 15, seed: 7 };

  it("counts letters without white space, and settles the last at in + stagger × (letters − 1)", () => {
    expect(scrambleLetters("THE WILD")).toBe(7);
    expect(scrambleSettleSeconds("THE WILD", anim)).toBeCloseTo(0.25 + 6 * 0.12);
    expect(scrambleSettleSeconds("GO", {})).toBeCloseTo(0.5 + SCRAMBLE_DEFAULTS.stagger);
  });

  it("settles a letter on the frame its time falls on, not one late from float noise", () => {
    // 0.25 + 3 × 0.12 is 0.61 as a person reads it; as doubles a sum lands either side of it.
    const at = (t: number) => scrambleAt("THE WILD", anim, "t", t).map((c) => c.glyph === null);
    expect(at(0.1 + 0.2 + 0.31)).toEqual([true, true, true, true, true, false, false, false]);
    expect(at(0.6)).toEqual([true, true, true, true, false, false, false, false]);
  });

  it("picks glyphs from the set by id, seed, letter and step", () => {
    const glyphs = (id: string, seed: number | undefined, t: number) =>
      scrambleAt("ABCDEFGH", { ...anim, seed }, id, t)
        .map((c) => c.glyph)
        .join("");
    for (const ch of glyphs("t", 7, 0)) expect(SCRAMBLE_DEFAULTS.glyphs).toContain(ch);
    expect(glyphs("t", 7, 0.01)).toBe(glyphs("t", 7, 0.06));
    expect(glyphs("t", 7, 0.07)).not.toBe(glyphs("t", 7, 0));
    expect(glyphs("t", 8, 0)).not.toBe(glyphs("t", 7, 0));
    expect(glyphs("u", 7, 0)).not.toBe(glyphs("t", 7, 0));
    expect(glyphs("t", undefined, 0)).not.toBe(glyphs("t", 7, 0));
  });
});

describe("ScrambleText", () => {
  it("is one Title with a scramble animation, its settle and every as the animation's in and stagger", () => {
    const made = ScrambleText({
      id: "wild",
      text: "THE WILD",
      start: 5.64,
      duration: 14,
      settle: 0.25,
      every: 0.12,
      step: 1 / 15,
      seed: 7,
      glyphs: "AB#",
      style: { size: 250, color: "#ff2b1c" },
      box: { x: 540, y: 450, origin: "center" },
    });
    expect(isValidElement(made)).toBe(true);
    expect(made.type).toBe(Title);
    expect(made.props).toEqual({
      id: "wild",
      start: 5.64,
      duration: 14,
      style: { size: 250, color: "#ff2b1c" },
      box: { x: 540, y: 450, origin: "center" },
      animation: { type: "scramble", in: 0.25, stagger: 0.12, step: 1 / 15, glyphs: "AB#", seed: 7 },
      children: "THE WILD",
    });
  });

  it("leaves out what it was not given, and follows an anchor", () => {
    const made = ScrambleText({ id: "w", text: "HI", anchor: "score", at: "beat:4", duration: 2 });
    const boxOf = (made: ReturnType<typeof ScrambleText>) => (made.props as { box?: unknown }).box;
    expect(boxOf(ScrambleText({ id: "w", text: "HI", box: { x: 10, y: 20 } }))).toEqual({
      origin: "center",
      x: 10,
      y: 20,
    });
    expect(boxOf(ScrambleText({ id: "w", text: "HI", box: { x: 10, origin: "topLeft" } }))).toEqual({
      origin: "topLeft",
      x: 10,
    });
    expect(made.props).toEqual({
      id: "w",
      anchor: "score",
      at: "beat:4",
      duration: 2,
      animation: { type: "scramble" },
      children: "HI",
    });
  });
});

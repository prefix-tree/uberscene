// The blurs, distortions and stylizers of batch 1: their defaults, their ranges, their families, the params at which
// they change nothing, and the ones that move with time.
import { describe, expect, it } from "vitest";

import { builtInShader, EFFECT_FAMILIES, effectEntry, isNeutral } from "@uberscene/kit/schema";
import { collectModule, loadModule, resolve } from "@uberscene/sdk";

import { propsOf } from "./helpers";

const MANIFEST = {
  assets: {
    waves: { id: "waves", kind: "image" as const, duration: 0, width: 64, height: 64 },
    grade: { id: "grade", kind: "lut" as const, duration: 0 },
  },
};

const stateOf = (effects: string) =>
  resolve(
    collectModule(
      loadModule(`import { Composition, Title, Track } from "@uberscene/kit";
export default function V() { return <Composition fps={30} width={640} height={360}><Track id="t" layout="free"><Title id="h0" start={0} duration={2} effects={[${effects}]}>Hi</Title></Track></Composition>; }`) as never,
    ),
    MANIFEST,
  );

const BLUR = ["directionalBlur", "bokehBlur"] as const;
const DISTORT = ["ripple", "twirl", "bulge", "waveWarp", "displacementMap", "mirror", "kaleidoscope"] as const;
const STYLIZE = ["posterize", "emboss", "findEdges", "tiles"] as const;
const ALL = [...BLUR, ...DISTORT, ...STYLIZE];

/** The params each one fills in when only its type (and the map's `src`) is written. */
const DEFAULTS: Readonly<Record<(typeof ALL)[number], Readonly<Record<string, unknown>>>> = {
  directionalBlur: { angle: 90, length: 30 },
  bokehBlur: { radius: 12, highlights: 0.5 },
  ripple: { amplitude: 8, wavelength: 60, speed: 60, center: [0.5, 0.5] },
  twirl: { angle: 120, radius: 300, center: [0.5, 0.5] },
  bulge: { amount: 0.5, radius: 200, center: [0.5, 0.5] },
  waveWarp: { amplitude: 10, wavelength: 120, angle: 90, speed: 40 },
  displacementMap: { src: "asset:waves", x: 20, y: 20 },
  mirror: { axis: "vertical", position: 0.5, flip: false },
  kaleidoscope: { segments: 6, angle: 0, center: [0.5, 0.5] },
  posterize: { levels: 6 },
  emboss: { angle: 315, strength: 2, distance: 1.5, grey: false },
  findEdges: { strength: 1.5, inverted: false, amount: 1 },
  tiles: { size: 24, gap: 2, color: "#1a1a1a" },
};

/** The params at which each changes nothing. */
const NEUTRAL: Readonly<Record<(typeof ALL)[number], Readonly<Record<string, unknown>>>> = {
  directionalBlur: { length: 0 },
  bokehBlur: { radius: 0 },
  ripple: { amplitude: 0 },
  twirl: { angle: 0 },
  bulge: { amount: 0 },
  waveWarp: { amplitude: 0 },
  displacementMap: { x: 0, y: 0 },
  mirror: { position: 1, flip: false },
  kaleidoscope: { segments: 1 },
  posterize: { levels: 256 },
  emboss: { strength: 0, grey: false },
  findEdges: { amount: 0 },
  tiles: { size: 1, gap: 0 },
};

describe("the blurs, distortions and stylizers of batch 1", () => {
  it("fill their defaults", () => {
    const state = stateOf(
      ALL.map((t) => (t === "displacementMap" ? `{ type: "${t}", src: "asset:waves" }` : `{ type: "${t}" }`)).join(
        ", ",
      ),
    );
    expect(state.errors).toEqual([]);
    ALL.forEach((t, i) => {
      expect([t, propsOf(state.items.get(`h0.effects.${i}`))?.params]).toEqual([t, DEFAULTS[t]]);
    });
  });

  it("say what is out of range, unknown or not one of the choices", () => {
    const state = stateOf(`{ type: "bulge", amount: 1.5 },
      { type: "kaleidoscope", segments: 0 },
      { type: "mirror", axis: "diagonal" },
      { type: "posterize", levels: 1 },
      { type: "tiles", size: 0 },
      { type: "displacementMap" },
      { type: "directionalBlur", radius: 4 }`);
    expect(state.errors.map((e) => `${e.id}.${e.prop}`)).toEqual([
      "h0.effects.0.amount",
      "h0.effects.1.segments",
      "h0.effects.2.axis",
      "h0.effects.3.levels",
      "h0.effects.4.size",
      "h0.effects.5.src",
      "h0.effects.6",
    ]);
  });

  it("read the map from an image, not a LUT", () => {
    expect(stateOf(`{ type: "displacementMap", src: "asset:grade" }`).errors.map((e) => e.message)).toEqual([
      "asset asset:grade is a lut; displacementMap reads an image",
    ]);
    expect(stateOf(`{ type: "displacementMap", src: "asset:nothing" }`).errors.map((e) => e.code)).toEqual([
      "MISSING_ASSET",
    ]);
  });

  it("are drawn by shaders with no CSS to fall back on, and declare where they change nothing", () => {
    for (const t of ALL) {
      const entry = effectEntry(t);
      expect([t, entry?.draw.kind]).toEqual([t, "shader"]);
      expect(entry?.draw.kind === "shader" && entry.draw.css).toBeFalsy();
      expect([t, entry?.neutral]).toEqual([t, NEUTRAL[t]]);
      expect(isNeutral(t, { ...DEFAULTS[t], ...NEUTRAL[t] })).toBe(true);
      expect(isNeutral(t, DEFAULTS[t])).toBe(false);
    }
    // A mirror whose kept side is flipped is not neutral at position 1.
    expect(isNeutral("mirror", { axis: "vertical", position: 1, flip: true })).toBe(false);
  });

  it("are listed in their families", () => {
    expect(EFFECT_FAMILIES.Blur?.slice(0, 2)).toEqual([...BLUR]);
    expect(EFFECT_FAMILIES.Distort?.slice(0, 7)).toEqual([...DISTORT]);
    expect(EFFECT_FAMILIES.Stylize?.slice(3, 7)).toEqual([...STYLIZE]);
  });

  it("posterize is a colour transform, so it joins a run of grades in one pass", () => {
    expect(builtInShader("posterize")?.colour?.fn).toBe("us_posterize");
  });

  it("the blurs draw in two passes, and the rest in one", () => {
    for (const t of ALL) expect([t, builtInShader(t)?.passes.length]).toEqual([t, BLUR.includes(t as never) ? 2 : 1]);
  });

  it("move with time where they say they do", () => {
    expect(builtInShader("ripple")?.passes[0]).toContain("time * params.speed");
    expect(builtInShader("waveWarp")?.passes[0]).toContain("time * params.speed");
    for (const t of ALL.filter((x) => x !== "ripple" && x !== "waveWarp"))
      for (const pass of builtInShader(t)?.passes ?? []) expect([t, /\btime\b/.test(pass)]).toEqual([t, false]);
  });

  it("the distortions read past the frame's edge at the edge", () => {
    for (const t of DISTORT) expect([t, builtInShader(t)?.passes[0]]).toEqual([t, expect.stringContaining("us_edge(")]);
  });
});

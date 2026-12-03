// The lens, retro and light effects of batch 2: their defaults, their ranges, their families, the params at which
// they change nothing, and the ones that move with time.
import { describe, expect, it } from "vitest";

import { builtInShader, EFFECT_FAMILIES, effectEntry, isNeutral } from "@uberscene/kit/schema";
import { collectModule, loadModule, resolve } from "@uberscene/sdk";

import { propsOf } from "./helpers";

const stateOf = (effects: string) =>
  resolve(
    collectModule(
      loadModule(`import { Composition, Title, Track } from "@uberscene/kit";
export default function V() { return <Composition fps={30} width={640} height={360}><Track id="t" layout="free"><Title id="h0" start={0} duration={2} effects={[${effects}]}>Hi</Title></Track></Composition>; }`) as never,
    ),
    { assets: {} },
  );

const BLUR = ["tiltShift", "sharpen"] as const;
const DISTORT = ["lensDistortion", "turbulentDisplace", "polarCoordinates", "offset"] as const;
const STYLIZE = ["glitch", "vhs", "threshold", "dither", "oilPaint"] as const;
const LIGHT = ["bloom", "lightRays"] as const;
const ALL = [...BLUR, ...DISTORT, ...STYLIZE, ...LIGHT];
/** The ones that change as the video plays, with nothing keyed. */
const MOVING: readonly string[] = ["turbulentDisplace", "glitch", "vhs"];

/** The params each one fills in when only its type is written. */
const DEFAULTS: Readonly<Record<(typeof ALL)[number], Readonly<Record<string, unknown>>>> = {
  tiltShift: { center: [0.5, 0.5], width: 80, feather: 120, radius: 8, angle: 0 },
  sharpen: { strength: 1, radius: 2 },
  lensDistortion: { amount: 0.4, zoom: 1 },
  turbulentDisplace: { amplitude: 20, size: 120, evolution: 0.5, seed: 0 },
  polarCoordinates: { direction: "toPolar", amount: 1 },
  offset: { x: 0, y: 0, wrap: true },
  glitch: { amount: 0.5, blockSize: 16, evolution: 12, seed: 0 },
  vhs: { amount: 0.5, tracking: 0.5, noise: 0.3, seed: 0 },
  threshold: { level: 0.5, softness: 0, dark: "#000000", light: "#ffffff", amount: 1 },
  dither: { levels: 2, size: 2, pattern: "bayer" },
  oilPaint: { radius: 4, sharpness: 0.8 },
  bloom: { threshold: 0.6, radius: 12, intensity: 1 },
  lightRays: { center: [0.5, 0.5], length: 240, threshold: 0.6, intensity: 1 },
};

/** The params at which each changes nothing. */
const NEUTRAL: Readonly<Record<(typeof ALL)[number], Readonly<Record<string, unknown>>>> = {
  tiltShift: { radius: 0 },
  sharpen: { strength: 0 },
  lensDistortion: { amount: 0, zoom: 1 },
  turbulentDisplace: { amplitude: 0 },
  polarCoordinates: { amount: 0 },
  offset: { x: 0, y: 0 },
  glitch: { amount: 0 },
  vhs: { amount: 0, tracking: 0, noise: 0 },
  threshold: { amount: 0 },
  dither: { levels: 256, size: 1 },
  oilPaint: { radius: 0 },
  bloom: { intensity: 0 },
  lightRays: { intensity: 0 },
};

describe("the lens, retro and light effects of batch 2", () => {
  it("fill their defaults", () => {
    const state = stateOf(ALL.map((t) => `{ type: "${t}" }`).join(", "));
    expect(state.errors).toEqual([]);
    ALL.forEach((t, i) => {
      expect([t, propsOf(state.items.get(`h0.effects.${i}`))?.params]).toEqual([t, DEFAULTS[t]]);
    });
  });

  it("say what is out of range, unknown or not one of the choices", () => {
    const state = stateOf(`{ type: "lensDistortion", amount: 1.5 },
      { type: "polarCoordinates", direction: "toSphere" },
      { type: "dither", levels: 1 },
      { type: "dither", pattern: "blue" },
      { type: "threshold", light: "white" },
      { type: "sharpen", strength: -1 },
      { type: "glitch", seed: 0.5 },
      { type: "offset", offset: 4 },
      { type: "turbulentDisplace", amount: 20 }`);
    expect(state.errors.map((e) => `${e.id}.${e.prop}`)).toEqual([
      "h0.effects.0.amount",
      "h0.effects.1.direction",
      "h0.effects.2.levels",
      "h0.effects.3.pattern",
      "h0.effects.4.light",
      "h0.effects.5.strength",
      "h0.effects.6.seed",
      "h0.effects.7",
      "h0.effects.8",
    ]);
  });

  it("take keys on every number", () => {
    const state = stateOf(`{ type: "bloom", intensity: [{ at: 0, value: 0 }, { at: 1, value: 2 }] },
      { type: "offset", x: [{ at: 0, value: 0 }, { at: 2, value: 640 }] },
      { type: "lensDistortion", amount: [{ at: 0, value: -1 }, { at: 1, value: 1 }] }`);
    expect(state.errors).toEqual([]);
  });

  it("are drawn by shaders with no CSS to fall back on, and declare where they change nothing", () => {
    for (const t of ALL) {
      const entry = effectEntry(t);
      expect([t, entry?.draw.kind]).toEqual([t, "shader"]);
      expect(entry?.draw.kind === "shader" && entry.draw.css).toBeFalsy();
      expect([t, entry?.neutral]).toEqual([t, NEUTRAL[t]]);
      expect(isNeutral(t, { ...DEFAULTS[t], ...NEUTRAL[t] })).toBe(true);
      expect(isNeutral(t, DEFAULTS[t])).toBe(t === "offset");
    }
    // A lens that bends nothing still magnifies when zoomed, and a dither of every level still shows its cells.
    expect(isNeutral("lensDistortion", { amount: 0, zoom: 2 })).toBe(false);
    expect(isNeutral("dither", { levels: 256, size: 4, pattern: "bayer" })).toBe(false);
    expect(isNeutral("vhs", { amount: 0, tracking: 0, noise: 0.2, seed: 0 })).toBe(false);
  });

  it("are listed in their families", () => {
    expect(EFFECT_FAMILIES.Blur?.slice(2)).toEqual([...BLUR]);
    expect(EFFECT_FAMILIES.Distort?.slice(7)).toEqual([...DISTORT]);
    expect(EFFECT_FAMILIES.Stylize?.slice(7)).toEqual([...STYLIZE]);
    expect(EFFECT_FAMILIES["Light and texture"]?.slice(2)).toEqual([...LIGHT]);
  });

  it("threshold is a colour transform, so it joins a run of grades in one pass", () => {
    expect(builtInShader("threshold")?.colour?.fn).toBe("us_threshold");
  });

  it("the ones built around a Gaussian blur draw it at the size its radius allows", () => {
    // The blur's two directions and the pass that uses it; with a bright pass before it for bloom; halved once from a
    // radius of 4, and again from 8.
    const steps = (t: string, params: Readonly<Record<string, unknown>>) => builtInShader(t)?.steps?.(params).length;
    expect(steps("sharpen", { strength: 1, radius: 2 })).toBe(3);
    expect(steps("tiltShift", { ...DEFAULTS.tiltShift, radius: 4 })).toBe(4);
    expect(steps("tiltShift", DEFAULTS.tiltShift)).toBe(5);
    expect(steps("bloom", DEFAULTS.bloom)).toBe(6);
    expect(builtInShader("lightRays")?.passes.length).toBe(2);
    for (const t of [...DISTORT, ...STYLIZE]) expect([t, builtInShader(t)?.passes.length]).toEqual([t, 1]);
  });

  it("move with time where they say they do, from a seed", () => {
    for (const t of ALL) {
      const passes = builtInShader(t)?.passes ?? [];
      expect([t, passes.some((pass) => /\btime\b/.test(pass))]).toEqual([t, MOVING.includes(t)]);
      expect([t, "seed" in DEFAULTS[t]]).toEqual([t, MOVING.includes(t)]);
    }
  });

  it("the distortions read past the frame's edge at the edge", () => {
    for (const t of DISTORT) expect([t, builtInShader(t)?.passes[0]]).toEqual([t, expect.stringContaining("us_edge(")]);
  });

  it("bloom and glow say which is for what", () => {
    expect(effectEntry("bloom")?.params.shape).not.toHaveProperty("color");
    expect(effectEntry("glow")?.params.shape).toHaveProperty("color");
  });
});

import { describe, expect, it } from "vitest";

import {
  capabilitiesOf,
  defaultTransitionParams,
  ELEMENTS,
  isKeyframeProperty,
  isVocabulary,
  SCHEMAS_BY_KIND,
  schemaFor,
  TRANSITION_PARAMS,
  TRANSITION_TYPES,
} from "@uberscene/kit/schema";

import { fixtureTree } from "./helpers";

describe("element schemas", () => {
  it("every component carries its kind, schema and capabilities", () => {
    for (const [name, component] of Object.entries(ELEMENTS)) {
      expect(isVocabulary(component)).toBe(true);
      expect(component.displayName).toBe(component.kind);
      expect(SCHEMAS_BY_KIND[component.kind]).toBe(component.schema);
      expect(capabilitiesOf(component.kind).placementScope).toBeDefined();
      expect(name.toLowerCase().startsWith(component.kind.slice(0, 3).toLowerCase())).toBe(true);
    }
    expect(isVocabulary(() => null)).toBe(false);
  });

  it("accepts every element in the sample file", () => {
    for (const node of fixtureTree().byId.values()) {
      // An engine layer (<Three>, <Motion>) is a layer with its engine's props, as the resolver reads it.
      const schema = schemaFor(node.kind, node.props);
      if (!schema) continue;
      const result = schema.safeParse(node.props);
      expect(result.success, `${node.kind} ${node.id}: ${result.success ? "" : result.error.message}`).toBe(true);
    }
  });

  it("rejects unknown props, bad ranges and bad references", () => {
    const clip = ELEMENTS.Clip.schema;
    expect(clip.safeParse({ id: "c", src: "asset:a", bogus: 1 }).success).toBe(false);
    expect(clip.safeParse({ id: "c", src: "asset:a", speed: 50 }).success).toBe(false);
    expect(clip.safeParse({ id: "c", src: "nope" }).success).toBe(false);
    expect(clip.safeParse({ id: "c", src: "asset:a", in: "word:x" }).success).toBe(false);
    expect(clip.safeParse({ id: "bad id", src: "asset:a" }).success).toBe(false);
    expect(clip.safeParse({ id: "c", src: "asset:a", in: "silence:2.end", duration: { match: "d" } }).success).toBe(
      true,
    );
  });

  it("applies defaults", () => {
    const parsed = ELEMENTS.Title.schema.parse({ id: "t" });
    expect(parsed.style).toEqual({
      font: "Inter",
      size: 48,
      weight: "bold",
      italic: false,
      color: "#ffffff",
      align: "center",
      valign: "middle",
      lineHeight: 1.2,
      letterSpacing: 0,
    });
    expect(ELEMENTS.Title.schema.parse({ id: "t", style: "h1" }).style).toMatchObject({ preset: "h1", size: 48 });
    expect(ELEMENTS.Track.schema.parse({ id: "t" })).toMatchObject({
      layout: "sequence",
      role: "general",
      locked: false,
    });
    expect(ELEMENTS.Composition.schema.parse({ fps: 30, width: 1920, height: 1080 })).toMatchObject({
      id: "composition",
      sampleRate: 48000,
      channels: 2,
    });
  });

  it("validates transition params per type", () => {
    for (const type of TRANSITION_TYPES) {
      expect(TRANSITION_PARAMS[type].safeParse({}).success, type).toBe(true);
      expect(
        ELEMENTS.Transition.schema.safeParse({ id: "x", type, params: defaultTransitionParams(type) }).success,
        type,
      ).toBe(true);
    }
    expect(
      ELEMENTS.Transition.schema.safeParse({ id: "x", type: "wipe", params: { direction: "sideways" } }).success,
    ).toBe(false);
    expect(ELEMENTS.Transition.schema.safeParse({ id: "x", on: "c1" }).success).toBe(false);
    expect(defaultTransitionParams("crossfade")).toEqual({ curve: "ease" });
  });

  it("knows keyframe properties of the parent element; an effect's params are keyframed inside the effect", () => {
    expect(isKeyframeProperty("transform.opacity")).toBe(true);
    expect(isKeyframeProperty("effect.fx1.radius")).toBe(false);
    expect(isKeyframeProperty("opacity")).toBe(false);
  });

  it("a sound's level and pan take a link, as the resolver always read one, and still no generator", () => {
    const clip = (more: object) => ELEMENTS.Clip.schema.safeParse({ id: "c", src: "asset:a", ...more }).success;
    expect(clip({ volume: { link: "talk.volume", scale: -0.5, offset: 1 } })).toBe(true);
    expect(clip({ pan: { link: "talk.volume" } })).toBe(true);
    expect(clip({ volume: [{ at: 0, value: 0 }] })).toBe(true);
    expect(clip({ volume: { type: "wiggle", amount: 0.1 } })).toBe(false);
    expect(ELEMENTS.Audio.schema.safeParse({ id: "a", src: "asset:a", volume: { link: "talk.volume" } }).success).toBe(
      true,
    );
    expect(ELEMENTS.Nested.schema.safeParse({ id: "n", of: () => null, volume: { link: "c.volume" } }).success).toBe(
      true,
    );
  });

  it("a captions box stays where it is written: numbers, and no keys, which nothing drew", () => {
    const captions = (box: object) => ELEMENTS.Captions.schema.safeParse({ id: "caps", box }).success;
    expect(captions({ x: 540, y: 1150, width: 900, origin: "center" })).toBe(true);
    expect(captions({ x: [{ at: 0, value: 0 }] })).toBe(false);
    expect(captions({ y: { type: "drift", speed: 4 } })).toBe(false);
  });

  it("Svg takes src or content, not both", () => {
    expect(ELEMENTS.Svg.schema.safeParse({ id: "v", src: "asset:logo", content: "<svg/>" }).success).toBe(false);
    expect(ELEMENTS.Svg.schema.safeParse({ id: "v" }).success).toBe(false);
  });
});

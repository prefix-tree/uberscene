import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { THEMES } from "@uberscene/kit";
import {
  type AssetManifest,
  buildSourceIndex,
  collectModule,
  endSeconds,
  lengthSeconds,
  lint,
  type Placement,
  type ResolvedState,
  resolve,
  startSeconds,
} from "@uberscene/sdk";

import * as brandSpot from "../brand-spot";
import * as highlights from "../highlights";
import * as productDemo from "../product-demo";
import * as slideshow from "../slideshow";
import * as stats from "../stats";
import * as talkingHead from "../talking-head";
import * as variants from "../variants";
import * as verticalPodcast from "../vertical-podcast";

/** A placement's props as values of no known type, which the test reads as the resolver wrote them. */
const propsOf = (p: Placement | undefined): Readonly<Record<string, unknown>> => p?.props ?? {};

/** A placement with its times as seconds beside it, to match `start`, `end` and `duration`. */
const seconds = (p: Placement | undefined) =>
  p && { ...p, start: startSeconds(p), end: endSeconds(p), duration: lengthSeconds(p) };

const root = join(import.meta.dirname, "..");
const manifest = JSON.parse(readFileSync(join(root, "uberscene.json"), "utf8")) as AssetManifest;

type Module = Parameters<typeof collectModule>[0];
const recipes: { name: string; file: string; mod: Module; check: (state: ResolvedState) => void }[] = [
  {
    name: "talking-head",
    file: "talking-head.tsx",
    mod: talkingHead as Module,
    check: (s) => {
      const at = (id: string) => s.items.get(id)!;
      expect(seconds(at("welcome"))).toMatchObject({ start: 0, source: { in: 0.4, asset: "podcast" } });
      expect(at("answer").source).toMatchObject({ in: manifest.assets.podcast!.transcript!.words[35]!.start });
      expect(at("thanks").range.start.toSeconds()).toBeCloseTo(at("welcome").range.end.toSeconds());
      expect(at("bed").range.end.toSeconds()).toBeCloseTo(s.composition.duration);
      expect(cues(s).map((c) => propsOf(c).text)).toEqual([
        "Welcome back to the show.",
        "Thanks for having me.",
        "So what is cold brew, in short?",
        "It is coffee steeped in cold water",
        "and simply left alone for a whole day.",
        "Why so long?",
        "Because cold water pulls the flavour out",
        "slowly and very gently.",
        "And the taste?",
        "The taste is sweeter and rounder,",
        "with almost none of the usual bitterness.",
        "That is the whole idea.",
      ]);
      expect(seconds(cues(s)[0])).toMatchObject({ start: 0, editable: "generated" });
    },
  },
  {
    name: "product-demo",
    file: "product-demo.tsx",
    mod: productDemo as Module,
    check: (s) => {
      expect(seconds(s.items.get("rec"))).toMatchObject({ start: 0, end: 20 });
      expect(seconds(s.items.get("ring-roast"))).toMatchObject({ start: 9, end: 10.5 });
      expect(seconds(s.items.get("click-order"))).toMatchObject({ start: 15 });
      expect(seconds(s.items.get("rec.transform.crop.x.1"))).toMatchObject({ start: 3 });
      expect(cues(s).map((c) => propsOf(c).text)).toEqual([
        "Open the menu.",
        "Choose a roast.",
        "Pick a grind and a size.",
        "Then order.",
      ]);
      expect(cues(s)[0]!.range.start.toSeconds()).toBeCloseTo(0.5);
    },
  },
  {
    name: "vertical-podcast",
    file: "vertical-podcast.tsx",
    mod: verticalPodcast as Module,
    check: (s) => {
      expect(s.composition).toMatchObject({ width: 1080, height: 1920 });
      expect(s.items.get("s0")?.props).toMatchObject({ transform: { crop: { x: 0.08 } } });
      expect(s.items.get("s1")?.props).toMatchObject({ transform: { crop: { x: 0.6 } } });
      expect(s.items.get("tag-s1")?.range.start.toSeconds()).toBeCloseTo(
        s.items.get("s1")!.range.start.toSeconds() + 0.2,
      );
      expect(s.items.has("tag-s2")).toBe(true);
      expect(s.items.has("tag-s7")).toBe(true);
      expect(cues(s).every((c) => String(propsOf(c).text).length <= 28)).toBe(true);
      expect(cues(s).length).toBeGreaterThan(12);
    },
  },
  {
    name: "slideshow",
    file: "slideshow.tsx",
    mod: slideshow as Module,
    check: (s) => {
      expect(seconds(s.items.get("p1"))).toMatchObject({ start: 0, end: 4, editable: "generated" });
      expect(s.items.get("p2")?.range.start.toSeconds()).toBeCloseTo(3.4);
      expect(s.items.get("p4")?.range.end.toSeconds()).toBeCloseTo(14.2);
      expect(s.items.get("bed")?.range.end.toSeconds()).toBeCloseTo(s.composition.duration);
      expect(seconds(s.items.get("p3.transform.scale.x.1"))).toMatchObject({
        start: s.items.get("p3")!.range.start.toSeconds() + 4,
      });
    },
  },
  {
    name: "stats",
    file: "stats.tsx",
    mod: stats as Module,
    check: (s) => {
      expect(seconds(s.items.get("bg"))).toMatchObject({ start: 0, end: 6 });
      expect(s.items.get("stat-cups")?.interior).toEqual({
        component: "Counter",
        props: { value: 12800, label: "cups poured", accent: "#7cff8a" },
      });
      expect(s.items.get("stat-on-time")?.range.start.toSeconds()).toBeCloseTo(6.4);
    },
  },
  {
    name: "variants",
    file: "variants.tsx",
    mod: variants as Module,
    check: (s) => {
      expect(s.tree.byId.get("headline")?.text).toBe("Fresh coffee, slow mornings");
      expect(s.items.get("card")?.props).toMatchObject({ src: "asset:logo" });
      expect(propsOf(s.items.get("headline"))?.style).toMatchObject({
        color: "#ff5a1f",
        font: THEMES.midnight.fonts.heading,
        size: 104,
      });
      const es = resolve(
        collectModule(variants as Module, {
          headline: "Café fresco, mañanas lentas",
          theme: "paper",
          accent: "#ffcc00",
        }),
        manifest,
      );
      expect(es.errors).toEqual([]);
      expect(es.tree.byId.get("headline")?.text).toBe("Café fresco, mañanas lentas");
      expect(propsOf(es.items.get("headline"))?.style).toMatchObject({
        color: "#ffcc00",
        font: THEMES.paper.fonts.heading,
      });
      expect(propsOf(es.items.get("captions"))?.style).toMatchObject({
        highlight: "#ffcc00",
        font: THEMES.paper.fonts.body,
      });
      expect(es.items.get("card")?.range.end.toSeconds()).toBe(s.items.get("card")?.range.end.toSeconds());
    },
  },
  {
    name: "highlights",
    file: "highlights.tsx",
    mod: highlights as Module,
    check: (s) => {
      expect(seconds(s.items.get("mc.cut-2"))).toMatchObject({
        start: 10,
        end: 25,
        editable: "generated",
        source: { asset: "cam-b" },
      });
      expect(seconds(s.items.get("mc.cut-3"))).toMatchObject({ start: 25 });
      expect(s.items.get("dense")).toMatchObject({ source: { in: 5.2, out: 7.64 } });
      expect(s.tracks.find((t) => t.id === "pull")?.hidden).toBe(true);
    },
  },
  {
    name: "brand-spot",
    file: "brand-spot.tsx",
    mod: brandSpot as Module,
    check: (s) => {
      expect(seconds(s.items.get("demo"))).toMatchObject({ start: 4, end: 10 });
      expect(seconds(s.items.get("window"))).toMatchObject({ start: 4, end: 10 });
      expect(s.items.get("step-2")?.range.start.toSeconds()).toBeCloseTo(7);
      expect(propsOf(s.items.get("name"))?.style).toMatchObject({
        font: THEMES.midnight.fonts.heading,
        color: THEMES.midnight.palette.text,
        size: 180,
      });
      // One prop swaps the look: fonts, colours and entrances follow; timing does not move.
      for (const theme of ["paper", "neon"] as const) {
        const t = resolve(collectModule(brandSpot as Module, { theme }), manifest);
        expect(t.errors).toEqual([]);
        expect(propsOf(t.items.get("name"))?.style).toMatchObject({
          font: THEMES[theme].fonts.heading,
          color: THEMES[theme].palette.text,
        });
        expect(propsOf(t.items.get("kicker"))?.style).toMatchObject({ color: THEMES[theme].palette.primary });
        expect(propsOf(t.items.get("composition"))?.background).toEqual({
          type: "color",
          color: THEMES[theme].palette.background,
        });
        // The drawn parts take the theme's palette: the steps fill in with each theme's own colours.
        expect(propsOf(t.items.get("steps"))?.sequence).not.toEqual(propsOf(s.items.get("steps"))?.sequence);
        expect(seconds(t.items.get("demo"))).toMatchObject({ start: 4, end: 10 });
      }
    },
  },
];

function cues(s: ResolvedState) {
  return [...s.items.values()]
    .filter((p) => p.kind === "caption")
    .sort((a, b) => a.range.start.toSeconds() - b.range.start.toSeconds());
}

describe("recipes", () => {
  for (const r of recipes) {
    describe(r.name, () => {
      const text = readFileSync(join(root, r.file), "utf8");
      it("passes the lint with no errors and no warnings", () => {
        expect(lint(text, { manifest })).toEqual([]);
      });
      it("resolves without errors and places what the brief asks for", () => {
        const state = resolve(collectModule(r.mod, {}, { index: buildSourceIndex(text) }), manifest);
        expect(state.errors).toEqual([]);
        r.check(state);
      });
    });
  }
});

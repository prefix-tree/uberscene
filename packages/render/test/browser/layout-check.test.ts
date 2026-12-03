import { createElement as h } from "react";

import { Caption, Captions, Clip, Composition, Mask, Shape, Svg, Title, Track, TypeCard } from "@uberscene/kit";
import { type AssetManifest, collect, resolve } from "@uberscene/sdk";

import { manifest } from "../../../player/e2e/app/composition";
import { mediaDir } from "../../../player/e2e/gen-media";
import { checkLayout, directoryResolver, formatLayout, type LayoutIssue } from "../../src";
import { subjectRects } from "../../src/layout-check";
import { toSource } from "../helpers/jsx";

const box = (
  id: string,
  x: number | { at: number; value: number }[],
  y: number,
  w: number,
  hgt: number,
  start = 0,
  duration = 1,
) =>
  h(Shape, {
    id,
    type: "rectangle",
    width: w,
    height: hgt,
    fill: "#ff0000",
    start,
    duration,
    box: { x, y, origin: "center" },
  });

async function check(
  composition: ReturnType<typeof h>,
  m: AssetManifest = manifest,
  extra: Partial<Omit<Parameters<typeof checkLayout>[0], "source">> & {
    source?: { readonly file: string; readonly text: string };
  } = {},
) {
  const state = resolve(collect(composition), m);
  expect(state.errors).toEqual([]);
  // The page loads the file itself: the text given (for the source positions), or the composition written back.
  const { source, ...rest } = extra;
  return checkLayout({
    state,
    media: directoryResolver(mediaDir, m),
    source: { ...(source ?? { text: toSource(composition) }), manifest: m },
    ...rest,
  });
}

const brief = (issues: readonly LayoutIssue[]) =>
  issues.map((i) => `${i.rule}:${i.id}${i.with ? `>${i.with}` : ""}@${i.from.toFixed(2)}-${i.to.toFixed(2)}`);

describe("checkLayout", () => {
  it("reports frame edges, the safe zone and captions, as runs of samples", async () => {
    // 640×360 at 30 fps; title-safe keeps 32 px at the sides and 18 px top and bottom.
    const result = await check(
      h(
        Composition,
        { fps: 30, width: 640, height: 360 },
        h(
          Track,
          { id: "t", layout: "free" },
          box("fine", 320, 120, 60, 60),
          box("edge", 620, 120, 100, 100),
          box("margin", 610, 120, 40, 40),
          box("low", 320, 310, 400, 30, 0.5, 0.5),
          h(Title, { id: "hi", start: 0, duration: 1, style: { size: 40 } }, "Hi"),
        ),
        h(
          Captions,
          { id: "caps", style: { size: 30 } },
          h(Caption, { id: "c1", start: 0, end: 1, text: "Hello world" }),
        ),
      ),
    );
    expect(result.samples).toBe(30);
    const issues = brief(result.issues);
    expect(issues).toContain("frame-edge:edge@0.00-0.97");
    expect(issues).toContain("safe-zone:margin>title-safe@0.00-0.97");
    expect(issues).toContain("captions:low>caps@0.50-0.97");
    expect(issues.filter((i) => i.includes(":fine") || i.includes(":hi") || i.includes(":caps"))).toEqual([]);
    expect(result.summary).toBe("3 layout issues on 3 elements in 30 samples (every frame, safe zone title-safe).");
  });

  it("says what is wrong and how to fix it, in words and transform props", async () => {
    const { issues } = await check(
      h(
        Composition,
        { fps: 10, width: 640, height: 360 },
        h(
          Track,
          { id: "t", layout: "free" },
          box("edge", 620, 120, 100, 100),
          box("wide", 320, 180, 700, 40),
          box("low", 320, 310, 400, 30),
        ),
        h(
          Captions,
          { id: "caps", style: { size: 30 } },
          h(Caption, { id: "c1", start: 0, end: 1, text: "Hello world" }),
        ),
      ),
    );
    const edge = issues.find((i) => i.id === "edge")!;
    expect(edge).toMatchObject({
      rule: "frame-edge",
      at: 0,
      box: { x: 570, y: 70, w: 100, h: 100 },
      area: { x: 0, y: 0, w: 640, h: 360 },
    });
    expect(edge.message).toBe('shape "edge" runs off the frame on the right by 30 px, from 0.00 s to 0.90 s.');
    expect(edge.fix).toBe("move it left 30 px (box.x 590)");
    expect(issues.find((i) => i.id === "wide")!.fix).toMatch(
      /^it is 700×40 px but the frame is 640×360: scale it to 0\.91 or less \(transform\.scale\)/,
    );
    const low = issues.find((i) => i.rule === "captions")!;
    expect(low.message).toBe('shape "low" covers captions "caps" from 0.00 s to 0.90 s.');
    expect(low.box?.y).toBe(295);
    expect(low.fix).toMatch(/^move it (up|down) \d+ px \(box\.y \d+\), then check again/);
  });

  it("points each issue at its place in the JSX, as a compiler does", async () => {
    const text = [
      'import { Composition, Shape, Track } from "@uberscene/kit";',
      "",
      "function Dot({ id }: { id: string }) {",
      '  return <Shape id={id} type="circle" width={60} height={60} fill="#f00" start={0} duration={1} box={{ x: 620, y: 180, origin: "center" }} />;',
      "}",
      "",
      "export default function Video() {",
      "  return (",
      '    <Composition id="v" fps={10} width={640} height={360}>',
      '      <Track id="t" layout="free">',
      '        <Shape id="edge" type="rectangle" width={100} height={100} fill="#f00" start={0} duration={1} box={{ x: 620, y: 120, origin: "center" }} />',
      '        <Dot id="d1" />',
      '        <Dot id="d2" />',
      "      </Track>",
      "    </Composition>",
      "  );",
      "}",
    ].join("\n");
    const Dot = ({ id }: { id: string }) =>
      h(Shape, {
        id,
        type: "circle",
        width: 60,
        height: 60,
        fill: "#f00",
        start: 0,
        duration: 1,
        box: { x: 620, y: 180, origin: "center" },
      });
    const el = h(
      Composition,
      { id: "v", fps: 10, width: 640, height: 360 },
      h(
        Track,
        { id: "t", layout: "free" },
        box("edge", 620, 120, 100, 100),
        h(Dot, { id: "d1" }),
        h(Dot, { id: "d2" }),
      ),
    );
    const result = await check(el, manifest, { source: { file: "video.tsx", text } });
    const edge = result.issues.find((i) => i.id === "edge")!;
    // The spot is the element's box, which the fix edits.
    expect(edge.source).toMatchObject({
      file: "video.tsx",
      line: 11,
      column: text.split("\n")[10]!.indexOf("box=") + 1,
    });
    const d2 = result.issues.find((i) => i.id === "d2")!;
    expect(d2.source).toMatchObject({ line: 13, column: 9, helper: "Dot" });
    const printed = formatLayout(result);
    expect(printed).toContain(
      `video.tsx:11:${edge.source!.column}: frame-edge: shape "edge" runs off the frame on the right by 30 px, from 0.00 s to 0.90 s.\n  11 | ${text.split("\n")[10]}\n     | ${" ".repeat(edge.source!.column - 1)}^\n  fix: move it left 30 px (box.x 590)`,
    );
    expect(printed).toContain("^ made by Dot()");
    expect(printed.trimEnd().endsWith(result.summary)).toBe(true);
  });

  it("reports a title too short to read, at its duration, beside the issues of frames", async () => {
    const text = [
      'import { Composition, Title, Track } from "@uberscene/kit";',
      "",
      "export default function Video() {",
      "  return (",
      '    <Composition id="v" fps={10} width={640} height={360}>',
      '      <Track id="t" layout="free">',
      '        <Title id="flash" start={0} duration={0.4}>SOMEONE SAT DOWN</Title>',
      '        <Title id="calm" start={0.5} duration={1}>HELLO</Title>',
      "      </Track>",
      "    </Composition>",
      "  );",
      "}",
    ].join("\n");
    const el = h(
      Composition,
      { id: "v", fps: 10, width: 640, height: 360 },
      h(
        Track,
        { id: "t", layout: "free" },
        h(Title, { id: "flash", start: 0, duration: 0.4 }, "SOMEONE SAT DOWN"),
        h(Title, { id: "calm", start: 0.5, duration: 1 }, "HELLO"),
      ),
    );
    const result = await check(el, manifest, { source: { file: "video.tsx", text } });
    expect(result.issues.map((i) => `${i.rule}:${i.id}`)).toEqual(["read-time:flash"]);
    const [flash] = result.issues;
    expect(flash).toMatchObject({ from: 0, to: 0.4, at: 0, seconds: 0.4, needs: 1.4 });
    expect(flash?.box).toBeUndefined();
    const line = text.split("\n")[6]!;
    expect(formatLayout(result)).toContain(
      `video.tsx:7:${line.indexOf("duration=") + 1}: read-time: "flash" is on screen 0.40 s; 3 words need 1.40 s to be read\n  7 | ${line}\n    | ${" ".repeat(line.indexOf("duration="))}^\n  fix: hold it 1.40 s or more (duration), or cut words`,
    );
    expect(result.summary).toMatch(/^1 layout issue on 1 element/);
  });

  it("reports a title over another title once, on the one drawn over it", async () => {
    const line = (id: string, y: number, start = 0) =>
      h(
        Title,
        { id, start, duration: 1, style: { size: 60 }, box: { x: 320, y, width: 500, height: 80, origin: "center" } },
        "OVERLAP",
      );
    const tight = await check(
      h(
        Composition,
        { fps: 10, width: 640, height: 360 },
        h(Track, { id: "t", layout: "free" }, line("a", 150), line("b", 190)),
      ),
    );
    const over = tight.issues.filter((i) => i.rule === "text-over-text");
    expect(brief(over)).toEqual(["text-over-text:b>a@0.00-0.90"]);
    expect(over[0]!.message).toBe('title "b" covers title "a" from 0.00 s to 0.90 s.');
    expect(over[0]!.fix).toMatch(/^move it (up|down) \d+ px .*, or start it after "a" ends, then check again/);
    const apart = await check(
      h(
        Composition,
        { fps: 10, width: 640, height: 360 },
        h(Track, { id: "t", layout: "free" }, line("a", 120), line("b", 220)),
      ),
    );
    expect(apart.issues.filter((i) => i.rule === "text-over-text")).toEqual([]);
    const later = await check(
      h(
        Composition,
        { fps: 10, width: 640, height: 360 },
        h(Track, { id: "t", layout: "free" }, line("a", 150), line("b", 190, 1)),
      ),
    );
    expect(later.issues.filter((i) => i.rule === "text-over-text")).toEqual([]);
  });

  it("reports a title whose text does not fit its box, across or down", async () => {
    const title = (id: string, text: string, box: object, extra: object = {}) =>
      h(
        Title,
        { id, start: 0, duration: 1, style: { size: 40 }, box: { x: 320, y: 180, origin: "center", ...box }, ...extra },
        text,
      );
    const result = await check(
      h(
        Composition,
        { fps: 10, width: 640, height: 360 },
        h(
          Track,
          { id: "t", layout: "free" },
          title("tall", "ONE\nTWO\nTHREE", { width: 300, height: 60 }),
          title("wide", "SUPERCALIFRAGILISTIC", { width: 150, height: 60 }),
        ),
      ),
    );
    const fit = result.issues.filter((i) => i.rule === "text-fit");
    expect(fit.map((i) => i.id).sort()).toEqual(["tall", "wide"]);
    const tall = fit.find((i) => i.id === "tall")!;
    expect(tall.message).toMatch(
      /^title "tall" does not fit its box: 3 lines of 48 px need 144 px, the box is 60 px high/,
    );
    expect(tall.fix).toBe("make box.height 144, or style.size 16 or less, or cut words");
    expect(tall.text).toMatchObject({ lines: 3, written: 3, box: { w: 300, h: 60 } });
    const wide = fit.find((i) => i.id === "wide")!;
    expect(wide.message).toMatch(/^title "wide" does not fit its box: its text is \d+ px wide, the box is 150 px wide/);
    expect(wide.fix).toMatch(/^make box\.width \d+, or style\.size \d+ or less$/);
  });

  it("reports a soft wrap only in a box the file gives a width, and judges a typed title by its whole text", async () => {
    const headline = (id: string, text: string, box: object, extra: object = {}) =>
      h(
        Title,
        { id, start: 0, duration: 1, style: { size: 40 }, box: { x: 320, y: 180, origin: "center", ...box }, ...extra },
        text,
      );
    const result = await check(
      h(
        Composition,
        { fps: 10, width: 640, height: 360 },
        h(Track, { id: "a", layout: "free" }, headline("narrow", "A LONG HEADLINE", { width: 200, height: 160 })),
        h(
          Track,
          { id: "b", layout: "free" },
          headline("broken", "A LONG\nHEADLINE", { y: 60, width: 200, height: 110 }),
        ),
        h(Track, { id: "c", layout: "free" }, headline("free", "A LONG HEADLINE", { y: 300, height: 50 })),
        h(
          Track,
          { id: "d", layout: "free" },
          headline(
            "typed",
            "A LONG HEADLINE",
            { x: 120, y: 300, width: 200, height: 100 },
            {
              animation: { type: "typewriter", in: 0.9 },
            },
          ),
        ),
      ),
    );
    const fit = result.issues.filter((i) => i.rule === "text-fit");
    expect(fit.map((i) => i.id).sort()).toEqual(["narrow", "typed"]);
    const narrow = fit.find((i) => i.id === "narrow")!;
    expect(narrow.message).toMatch(/^title "narrow" wraps onto 2 lines in a 200 px wide box; on one line it is \d+ px/);
    expect(narrow.fix).toMatch(
      /^widen box\.width to \d+, make style\.size \d+ or less, or write a line break where it should break$/,
    );
    // Typed in: reported from the first frame it draws anything (0.1 s, one letter in), judged on its whole text.
    expect(fit.find((i) => i.id === "typed")!.from).toBe(0.1);
  });

  it("points an element a loop made at the JSX in the loop, and lists issues by line", async () => {
    const text = [
      'import { Composition, Shape, Track } from "@uberscene/kit";',
      "export default function Video() {",
      "  return (",
      '    <Composition id="v" fps={10} width={640} height={360}>',
      '      <Track id="t" layout="free">',
      '        <Shape id="late" type="rectangle" width={40} height={40} fill="#f00" start={0.5} duration={0.5} box={{ x: 650, y: 180, origin: "center" }} />',
      "        {[0, 1].map((i) => (",
      '          <Shape key={i} id={`dot-${i}`} type="circle" width={40} height={40} fill="#f00" start={0} duration={1} box={{ x: 520 + 130 * i, y: 120, origin: "center" }} />',
      "        ))}",
      "        {[0, 1].map((i) => (",
      '          <Shape key={i} id={`bar-${i}`} type="rectangle" width={40} height={10} fill="#00f" start={0} duration={1} box={{ x: 320 - 100 * i, y: 280, origin: "center" }} />',
      "        ))}",
      "      </Track>",
      "    </Composition>",
      "  );",
      "}",
    ].join("\n");
    const el = h(
      Composition,
      { id: "v", fps: 10, width: 640, height: 360 },
      h(
        Track,
        { id: "t", layout: "free" },
        box("late", 650, 180, 40, 40, 0.5, 0.5),
        ...[0, 1].map((i) =>
          h(Shape, {
            key: `d${i}`,
            id: `dot-${i}`,
            type: "circle",
            width: 40,
            height: 40,
            fill: "#f00",
            start: 0,
            duration: 1,
            box: { x: 520 + 130 * i, y: 120, origin: "center" },
          }),
        ),
        ...[0, 1].map((i) =>
          h(Shape, {
            key: `b${i}`,
            id: `bar-${i}`,
            type: "rectangle",
            width: 40,
            height: 10,
            fill: "#00f",
            start: 0,
            duration: 1,
            box: { x: 320 - 100 * i, y: 280, origin: "center" },
          }),
        ),
      ),
    );
    const result = await check(el, manifest, { source: { file: "video.tsx", text } });
    // "late" breaks from 0.5 s and "dot-1" from 0 s, but "late" comes first in the file.
    expect(result.issues.map((i) => `${i.id}@${i.source?.line}`)).toEqual(["late@6", "dot-1@8"]);
    expect(result.issues[1]!.source).toMatchObject({ line: 8, column: 11, loop: true });
    expect(formatLayout(result)).toContain('^ made in a loop, as "dot-1"');
  });

  it("refuses a step or range that is not a number instead of checking nothing", async () => {
    const el = h(
      Composition,
      { fps: 10, width: 640, height: 360 },
      h(Track, { id: "t", layout: "free" }, box("a", 320, 180, 10, 10)),
    );
    await expect(check(el, manifest, { step: Number("0,5") })).rejects.toThrow(/step must be above 0 seconds, got NaN/);
    await expect(check(el, manifest, { from: Number("abc") })).rejects.toThrow(/from must be 0 or more/);
    await expect(check(el, manifest, { step: 0 })).rejects.toThrow(/step/);
  });

  it("catches what happens between samples a person would take: a slide into the edge", async () => {
    const result = await check(
      h(
        Composition,
        { fps: 30, width: 640, height: 360 },
        h(
          Track,
          { id: "t", layout: "free" },
          box(
            "slide",
            [
              { at: 1, value: 320 },
              { at: 2, value: 720 },
            ],
            180,
            60,
            60,
            0,
            2,
          ),
        ),
      ),
      manifest,
      { safeZone: { top: 0, right: 0, bottom: 0, left: 0 } },
    );
    const [edge] = result.issues;
    expect(result.issues).toHaveLength(1);
    // The right side (x + 30) passes 640 once x > 610: 1.725 s into the ramp.
    expect(edge).toMatchObject({ rule: "frame-edge", id: "slide" });
    expect(edge!.from).toBeGreaterThan(1.68);
    expect(edge!.from).toBeLessThan(1.78);
    expect(edge!.to).toBeCloseTo(59 / 30);
  });

  it("names a platform zone, and leaves out backgrounds that fill the frame", async () => {
    // 360×640 vertical: TikTok's bottom 660/1920 is 220 px, so anything below y 420 is under its UI.
    const result = await check(
      h(
        Composition,
        { fps: 10, width: 360, height: 640 },
        h(Track, { id: "t", layout: "free" }, box("bg", 180, 320, 360, 640), box("cta", 180, 520, 200, 60)),
      ),
      manifest,
      { safeZone: "tiktok" },
    );
    expect(brief(result.issues)).toEqual(["safe-zone:cta>tiktok@0.00-0.90"]);
  });

  it("leaves out a card the file marks as a ground, and still checks the one it does not", async () => {
    // Two cards reach into the bottom margin and over the captions; only the unmarked one is reported.
    const card = (id: string, ground?: true) =>
      h(Shape, {
        id,
        type: "rectangle",
        width: 300,
        height: 120,
        fill: "#2244ff",
        start: 0,
        duration: 1,
        box: { x: id === "panel" ? 170 : 470, y: 300, origin: "center" },
        ...(ground ? { ground } : {}),
      });
    const result = await check(
      h(
        Composition,
        { fps: 10, width: 640, height: 360 },
        h(Track, { id: "cards", layout: "free" }, card("panel", true), card("note")),
        h(
          Captions,
          { id: "caps", style: { size: 30 } },
          h(Caption, { id: "c1", start: 0, end: 1, text: "Hello world" }),
        ),
      ),
    );
    const ids = new Set(result.issues.map((i) => i.id));
    expect(ids.has("note")).toBe(true);
    expect(ids.has("panel")).toBe(false);
  });

  it("checks against the manifest's subject boxes through the clip's transform", async () => {
    const m: AssetManifest = {
      assets: {
        ...manifest.assets,
        bars: {
          ...manifest.assets.bars!,
          subjects: [
            { t: 0, x: 0.4, y: 0.2, w: 0.2, h: 0.5 },
            { t: 2, x: 0, y: 0, w: 0.1, h: 0.1 },
          ],
        },
      },
    };
    const el = h(
      Composition,
      { fps: 10, width: 640, height: 360 },
      h(Track, { id: "v" }, h(Clip, { id: "c", src: "asset:bars", in: 0, out: 2 })),
      h(Track, { id: "t", layout: "free" }, box("face", 320, 180, 40, 40), box("aside", 120, 180, 40, 40)),
    );
    const result = await check(el, m);
    // The second box (t 2) is nearer from 1 s on and sits in the top-left corner, clear of "face".
    expect(brief(result.issues)).toEqual(["subject:face>subject@0.00-0.90"]);

    // Scaled to half about the centre, the subject's box (256..384 × 72..252) halves too.
    const scaled = resolve(
      collect(
        h(
          Composition,
          { fps: 10, width: 640, height: 360 },
          h(Track, { id: "v" }, h(Clip, { id: "c", src: "asset:bars", in: 0, out: 2, transform: { scale: 0.5 } })),
        ),
      ),
      m,
    );
    const [r] = subjectRects(scaled, 0);
    expect(r!.x).toBeCloseTo(288);
    expect(r!.y).toBeCloseTo(126);
    expect(r!.w).toBeCloseTo(64);
    expect(r!.h).toBeCloseTo(90);
  });

  it("does not count a hollow frame around the subject as covering it", async () => {
    const el = h(
      Composition,
      { fps: 10, width: 640, height: 360 },
      h(Track, { id: "v" }, h(Clip, { id: "c", src: "asset:bars", in: 0, out: 1 })),
      h(
        Track,
        { id: "t", layout: "free" },
        // Corner brackets: four marks at the corners of a 300x260 box, hollow in the middle.
        h(Svg, {
          id: "brackets",
          start: 0,
          duration: 1,
          content:
            "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 260'><path d='M3 43V3H43M257 3H297V43M297 217V257H257M43 257H3V217' stroke='#ffffff' stroke-width='6' fill='none'/></svg>",
        }),
        box("solid", 320, 180, 40, 40),
      ),
    );
    // The subject fills the middle of the brackets, clear of their corner marks.
    const result = await check(el, manifest, { subject: { x: 0.35, y: 0.25, w: 0.3, h: 0.5 } });
    expect(brief(result.issues)).toEqual(["subject:solid>subject@0.00-0.90"]);
  });

  it("falls back to a given subject region while footage without subject boxes shows", async () => {
    const el = h(
      Composition,
      { fps: 10, width: 640, height: 360 },
      h(Track, { id: "v" }, h(Clip, { id: "c", src: "asset:bars", in: 0, out: 1 })),
      h(Track, { id: "t", layout: "free" }, box("face", 320, 180, 40, 40, 0, 2)),
    );
    const result = await check(el, manifest, { subject: { x: 0.3, y: 0.1, w: 0.4, h: 0.6 } });
    // The clip ends at 1 s; after it there is no footage, so no subject.
    expect(brief(result.issues)).toEqual(["subject:face>subject@0.00-0.90"]);
  });

  it("measures the captions alone when a type card is on screen with them", async () => {
    // The card's lines are in the top half and the captions at the bottom: nothing covers anything.
    const result = await check(
      h(
        Composition,
        { fps: 10, width: 640, height: 360 },
        h(
          Track,
          { id: "t", layout: "free" },
          ...(TypeCard({
            id: "tc",
            start: 0,
            duration: 1,
            box: { x: 320, y: 100 },
            width: 400,
            height: 140,
            size: 36,
            lines: [
              { text: "STRESS", struck: { offset: 0.3 } },
              { text: "ENERGY", offset: 0.2, pill: "#00aaff" },
            ],
          }) as never[]),
        ),
        h(
          Captions,
          { id: "caps", style: { size: 30 } },
          h(Caption, { id: "c1", start: 0, end: 1, text: "Hello world" }),
        ),
      ),
    );
    expect(brief(result.issues)).toEqual([]);
  });

  it("measures a moment when the captions have nothing to say", async () => {
    // A cue for the first half second and none after: from then the captions element is on the page and empty.
    const result = await check(
      h(
        Composition,
        { fps: 10, width: 640, height: 360 },
        h(Track, { id: "t", layout: "free" }, box("edge", 620, 120, 100, 100, 0, 1)),
        h(Captions, { id: "caps", style: { size: 30 } }, h(Caption, { id: "c1", start: 0, end: 0.5, text: "Hello" })),
      ),
    );
    expect(result.samples).toBe(10);
    expect(brief(result.issues)).toEqual(["frame-edge:edge@0.00-0.90"]);
  });

  it("measures the captions where their box puts them", async () => {
    const caps = (props: Record<string, unknown>) =>
      check(
        h(
          Composition,
          { fps: 10, width: 640, height: 360 },
          h(
            Captions,
            { id: "caps", style: { size: 30 }, ...props },
            h(Caption, { id: "c1", start: 0, end: 1, text: "Hello world" }),
          ),
        ),
      );
    // In a narrow column at the left, clear of the edges: nothing to report.
    expect(
      brief(
        (await caps({ box: { x: 170, y: 180, width: 240, origin: "center" }, style: { size: 30, align: "left" } }))
          .issues,
      ),
    ).toEqual([]);
    // Pushed right until the line crosses the frame's edge: reported, with the props that move it back.
    const { issues } = await caps({ box: { x: 600, y: 180, origin: "center" } });
    expect(brief(issues)).toEqual(["frame-edge:caps@0.00-0.90"]);
    expect(issues[0]!.fix).toMatch(
      /^move the captions left \d+ px \(box\.x .*a narrower box\.width, or a smaller style\.size\)/,
    );
  });
});

describe("an overlay drawn into the canvas", () => {
  // A title past the right edge of the title-safe area, over footage: plain, blended, masked. The blended and the
  // masked one are painted on the canvas, their DOM laid out but not shown; the check measures them all alike.
  const issuesOf = async (props: Record<string, unknown>, children: ReturnType<typeof h>[] = []) => {
    const result = await check(
      h(
        Composition,
        { fps: 30, width: 640, height: 360 },
        h(Track, { id: "main" }, h(Clip, { id: "bars", src: "asset:solid", in: 0, out: 1 })),
        h(
          Track,
          { id: "t", layout: "free" },
          h(
            Title,
            {
              id: "hi",
              start: 0,
              duration: 2,
              style: { size: 40, color: "#ffffff" },
              box: { x: 600, y: 180, origin: "center" },
              ...props,
            },
            "Hello there",
            ...children,
          ),
        ),
      ),
    );
    return result.issues.map((i) => ({ rule: i.rule, with: i.with, from: i.from, to: i.to, box: i.box, fix: i.fix }));
  };

  it("reports the same issues with the same fixes for a plain, a blended and a masked title", async () => {
    const plain = await issuesOf({});
    expect(plain.some((i) => i.rule === "safe-zone" || i.rule === "frame-edge")).toBe(true);
    expect(await issuesOf({ blend: "multiply" })).toEqual(plain);
    expect(await issuesOf({}, [h(Mask, { id: "m", shape: { rect: { x: 0, y: 0, width: 1, height: 1 } } })])).toEqual(
      plain,
    );
  });
});

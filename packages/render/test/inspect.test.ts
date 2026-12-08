import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { parseMoments, resolveMoments } from "@uberscene/sdk";

import { describeAt, inspect, loadVideo } from "../src";

const scratch = join(import.meta.dirname, ".tmp", "inspect");
let dir = "";
let file = "";

const words = Array.from({ length: 12 }, (_, i) => ({ i, text: `w${i}`, start: i * 0.5, end: i * 0.5 + 0.4 }));
const VIDEO = `import { Audio, Clip, Composition, Title, Track, Transition } from "@uberscene/kit";
export const manifest = { assets: {
  talk: { id: "talk", kind: "video", duration: 10, fps: 30, width: 640, height: 360,
    audio: { sampleRate: 48000, channels: 2, streams: 1 }, transcript: { words: ${JSON.stringify(words)} } },
  broll: { id: "broll", kind: "video", duration: 10, fps: 30, width: 640, height: 360 },
  music: { id: "music", kind: "audio", duration: 30, audio: { sampleRate: 48000, channels: 2, streams: 1 } },
} };
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="main">
        <Clip id="hook" src="asset:talk" in="word:0" out="word:7.end" fade={{ in: 1 }} transform={{ scale: { x: [{ at: 0, value: 1 }, { at: 2, value: 1.2 }], y: 1 } }} effects={[{ type: "exposure", stops: [{ at: 0, value: 0 }, { at: 2, value: 1 }] }]} />
        <Transition id="x1" type="crossfade" duration={0.5} />
        <Clip id="broll" src="asset:broll" in={2} out={5} />
      </Track>
      <Track id="text">
        <Title id="point" anchor="hook" at="word:2" duration={1.5}>The point</Title>
      </Track>
      <Track id="music" layout="free">
        <Audio id="bed" src="asset:music" start={0} duration={6} volume={0.5} />
      </Track>
    </Composition>
  );
}
`;

beforeAll(() => {
  mkdirSync(scratch, { recursive: true });
  dir = mkdtempSync(join(scratch, "i-"));
  file = join(dir, "video.tsx");
  writeFileSync(file, VIDEO);
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const viewAt = async (list: string) => {
  const { state } = await loadVideo(file);
  expect(state.errors).toEqual([]);
  const { moments, errors } = resolveMoments(state, parseMoments(list));
  expect(errors).toEqual([]);
  return moments.map((m) => describeAt(state, m));
};

describe("describeAt", () => {
  it("lists what is drawn from the top down, with keyframed values at that moment", async () => {
    const [view] = await viewAt("1");
    expect(view?.seen.map((s) => s.id)).toEqual(["point", "hook"]);
    const hook = view?.seen[1];
    // Half way through two-second keyframes: the effect's param and the transform are half way too.
    expect(hook?.effects).toEqual([{ id: "hook.effects.0", type: "exposure", params: { stops: 0.5 } }]);
    expect(hook?.transform).toEqual({ scale: { x: 1.1, y: 1 } });
    expect(hook?.sourceTime).toBe(1);
    expect(view?.seen[0]).toMatchObject({ kind: "title", text: "The point", progress: 0 });
  });

  it("lists a title drawn into the canvas (a blend) where it lists a plain one, above the footage", async () => {
    const blended = join(dir, "blended.tsx");
    writeFileSync(blended, VIDEO.replace("duration={1.5}>The point", 'duration={1.5} blend="multiply">The point'));
    const { state } = await loadVideo(blended);
    const { moments } = resolveMoments(state, parseMoments("1"));
    const view = describeAt(state, moments[0]!);
    expect(view.seen.map((s) => s.id)).toEqual(["point", "hook"]);
    expect(view.seen[0]).toMatchObject({ kind: "title", text: "The point", progress: 0 });
  });

  it("says what is heard and at what gain, the word being said and nothing for a silent clip", async () => {
    const [early, later, broll] = await viewAt("0.5,1.5,5");
    // The clip fades in over its first second; the music plays at half volume throughout.
    expect(early?.heard).toEqual([
      { id: "hook", track: "main", asset: "talk", gain: 0.5 },
      { id: "bed", track: "music", asset: "music", gain: 0.5 },
    ]);
    expect(later?.heard[0]?.gain).toBe(1);
    expect(early?.word).toEqual({ i: 1, text: "w1", clip: "hook" });
    // The b-roll has no sound of its own.
    expect(broll?.heard.map((h) => h.id)).toEqual(["bed"]);
    expect(broll?.word).toBeUndefined();
  });

  it("shows both clips inside a transition and how far through it is", async () => {
    const [mid] = await viewAt("x1.mid");
    expect(mid?.seen.map((s) => [s.id, s.transition?.role])).toEqual([
      ["broll", "in"],
      ["hook", "out"],
    ]);
    // Progress is eased by the transition's curve, so half way in time is past half way through.
    expect(mid?.seen[0]?.transition?.progress).toBeGreaterThan(0.5);
    expect(mid?.seen[0]?.transition?.progress).toBeLessThan(1);
    expect(mid?.seen[1]?.transition?.progress).toBe(mid?.seen[0]?.transition?.progress);
  });
});

describe("inspect", () => {
  it("prints the timeline: the video, each track's elements in order, and the cuts", async () => {
    const { state } = await loadVideo(file);
    const { output, errors } = inspect("video.tsx", state);
    expect(errors).toEqual([]);
    expect(output).toBe(`video.tsx  640x360  30 fps  6.40 s (192 frames)  0 errors
track main (sequence)
     0.00–3.90     clip        hook  asset:talk 0.00–3.90  words 0–7 "w0 w1 w2 w3 w4 w5 w6 w7"  effects: hook.effects.0(exposure stops=0)  keyframes: transform.scale.x, effects.0.stops
     3.40–3.90     transition  x1  crossfade (hook → broll)
     3.40–6.40     clip        broll  asset:broll 2.00–5.00
track text (sequence)
     1.00–2.50     title       point  "The point"  anchor hook at word:2
track music (free)
     0.00–6.00     audio       bed  asset:music 0.00–6.00
cuts: 3.40 hook→broll (x1)
`);
  });

  it("prints flat rows as JSON, with the moments when asked", async () => {
    const { state } = await loadVideo(file);
    const rows = JSON.parse(inspect("video.tsx", state, { json: true }).output);
    expect(Object.keys(rows)).toEqual([
      "knobs",
      "composition",
      "tracks",
      "elements",
      "effects",
      "keyframes",
      "generators",
      "words",
      "cuts",
      "music",
      "beats",
      "errors",
    ]);
    expect(rows.elements.find((e: { id: string }) => e.id === "broll")).toMatchObject({ start: 3.4, startFrame: 102 });
    const withAt = JSON.parse(inspect("video.tsx", state, { json: true, at: "point.start" }).output);
    expect(withAt.at).toHaveLength(1);
    expect(withAt.at[0]).toMatchObject({ label: "point.start", time: 1, frame: 30, word: { i: 2 } });
  });

  it("prints each moment, and reports the ones it cannot find", async () => {
    const { state } = await loadVideo(file);
    const { output, errors } = inspect("video.tsx", state, { at: "word:2,nope" });
    expect(errors).toEqual(['nope: the file has no element with the id "nope"']);
    expect(output).toBe(`word:2  1.00 s  frame 30  (word 2 "w2" in hook)
  seen: title point  0% through  "The point"
  seen: clip hook  26% through  source 1.00 s  transform scale.x=1.1 scale.y=1  hook.effects.0(exposure stops=0.5)
  heard: hook (asset:talk) gain 1.00
  heard: bed (asset:music) gain 0.50
  said: word 2 "w2" in hook
`);
  });
});

describe("uberscene inspect", () => {
  const cli = join(import.meta.dirname, "..", "src", "cli.ts");
  // No browser may start: one that does not exist is named, and the command still answers.
  const env = { ...process.env, UBERSCENE_CHROMIUM: "/nonexistent/chrome" };

  it("prints the timeline without a browser, and exits 0", () => {
    const out = execFileSync("node", ["--import", "tsx", cli, "inspect", file], { encoding: "utf8", env });
    expect(out).toContain("track main (sequence)");
    expect(out).toContain("cuts: 3.40 hook→broll (x1)");
  });

  it("exits 1 and lists the forms for a moment that is not one", () => {
    const run = spawnSync("node", ["--import", "tsx", cli, "inspect", file, "--at", "1,what?"], {
      encoding: "utf8",
      env,
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("1  1.00 s  frame 30");
    expect(run.stderr).toContain('error: "what?" is not a moment; a moment is one of: 4.5 (seconds), 90f (a frame)');
  });

  it("exits 2 with the usage when no file is given", () => {
    const run = spawnSync("node", ["--import", "tsx", cli, "inspect"], { encoding: "utf8", env });
    expect(run.status).toBe(2);
    expect(run.stderr).toContain("uberscene inspect <file.tsx>");
  });
});

describe("uberscene look", () => {
  const cli = join(import.meta.dirname, "..", "src", "cli.ts");
  const env = { ...process.env, UBERSCENE_CHROMIUM: "/nonexistent/chrome" };

  it("exits 2 with the usage when no file is given", () => {
    const run = spawnSync("node", ["--import", "tsx", cli, "look"], { encoding: "utf8", env });
    expect(run.status).toBe(2);
    expect(run.stderr).toContain("uberscene look <file.tsx>");
  });

  it("refuses what it cannot draw before it starts a browser", () => {
    const run = spawnSync("node", ["--import", "tsx", cli, "look", file, "--without", "hook"], {
      encoding: "utf8",
      env,
    });
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("error: --without hook: a clip cannot be left out without moving the cut");
  });
});

describe("inspect, a transition at one edge", () => {
  it("names the element and the edge", async () => {
    const edge = join(dir, "edge.tsx");
    writeFileSync(
      edge,
      `import { Clip, Composition, Track, Transition } from "@uberscene/kit";
export const manifest = { assets: { broll: { id: "broll", kind: "video", duration: 10, fps: 30, width: 640, height: 360 } } };
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="over" layout="free">
        <Clip id="pip" src="asset:broll" in={0} out={2} start={1} />
        <Transition id="pin" on="pip" edge="in" type="wipe" duration={0.6} />
        <Transition id="pout" on="pip" edge="out" duration={0.5} />
      </Track>
    </Composition>
  );
}
`,
    );
    const video = await loadVideo(edge);
    const { output, errors } = inspect(edge, video.state, {});
    expect(errors).toEqual([]);
    expect(output).toMatch(/1\.00–1\.60\s+transition\s+pin\s+wipe \(in of pip\)/);
    expect(output).toMatch(/2\.50–3\.00\s+transition\s+pout\s+crossfade \(out of pip\)/);
  });
});

describe("inspect, a file's knobs", () => {
  it("lists each schema value with its kind, value and meaning, before the timeline and in the JSON", async () => {
    const knobs = join(dir, "knobs.tsx");
    writeFileSync(
      knobs,
      `import { z } from "zod";
import { Composition, knob, Title, Track } from "@uberscene/kit";
export const manifest = { assets: {} };
export const schema = z.object({
  title: z.string().describe("Headline over the first shot"),
  accent: knob.color().describe("Colour of the headline"),
  look: z.enum(["dark", "light"]),
  cards: z.number().min(1).max(6).optional(),
});
export const defaults = { title: "Hello", accent: "#ff5a1f", look: "dark" };
export default function Video({ title, accent }: z.infer<typeof schema>) {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="text" layout="free">
        <Title id="t" start={0} duration={2} style={{ color: accent }}>{title}</Title>
      </Track>
    </Composition>
  );
}
`,
    );
    const video = await loadVideo(knobs, { props: { title: "Changed" } });
    const { output } = inspect("knobs.tsx", video.state, { knobs: video.knobs });
    expect(output.split("\n").slice(1, 5)).toEqual([
      'knob title  text  = Changed  "Headline over the first shot"',
      'knob accent  color  = #ff5a1f  "Colour of the headline"',
      "knob look  choice of dark | light  = dark",
      "knob cards  number 1..6, optional",
    ]);
    const rows = JSON.parse(inspect("knobs.tsx", video.state, { json: true, knobs: video.knobs }).output);
    expect(rows.knobs[1]).toEqual({
      key: "accent",
      description: "Colour of the headline",
      kind: "color",
      optional: false,
      value: "#ff5a1f",
    });
  });
});

describe("inspect, a layer that is a ground", () => {
  it("says so on its line and in its row", async () => {
    const ground = join(dir, "ground.tsx");
    writeFileSync(
      ground,
      `import { Composition, Layer, Track } from "@uberscene/kit";
export const manifest = { assets: {} };
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="t" layout="free">
        <Layer id="wall" start={0} duration={2} ground><div /></Layer>
        <Layer id="card" start={0} duration={2}><div /></Layer>
      </Track>
    </Composition>
  );
}
`,
    );
    const video = await loadVideo(ground);
    expect(video.state.errors).toEqual([]);
    const { output } = inspect(ground, video.state, {});
    expect(output).toMatch(/layer\s+wall\s+ground/);
    expect(output).not.toMatch(/layer\s+card\s+ground/);
    const rows = JSON.parse(inspect(ground, video.state, { json: true }).output);
    expect(JSON.stringify(rows)).toContain('"ground":true');
  });

  it("says so for a shape, an SVG and a sticker too", async () => {
    const file = join(dir, "ground-shapes.tsx");
    writeFileSync(
      file,
      `import { Composition, Shape, Svg, Track } from "@uberscene/kit";
export const manifest = { assets: {} };
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="t" layout="free">
        <Shape id="panel" start={0} duration={2} type="rectangle" fill="#ffffff" ground />
        <Shape id="note" start={0} duration={2} type="rectangle" fill="#ffffff" />
        <Svg id="frame" start={0} duration={2} content="<svg viewBox='0 0 1 1'><rect width='1' height='1'/></svg>" ground />
      </Track>
    </Composition>
  );
}
`,
    );
    const video = await loadVideo(file);
    expect(video.state.errors).toEqual([]);
    const { output } = inspect(file, video.state, {});
    expect(output).toMatch(/shape\s+panel\s+ground/);
    expect(output).toMatch(/svg\s+frame\s+ground/);
    expect(output).not.toMatch(/shape\s+note\s+ground/);
  });
});

describe("inspect, an overlay that follows another", () => {
  it("says which it follows and where that carries it", async () => {
    const file = join(dir, "follow.tsx");
    writeFileSync(
      file,
      `import { Composition, Shape, Track } from "@uberscene/kit";
export const manifest = { assets: {} };
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="rig" layout="free">
        <Shape id="arm" start={0} duration={2} type="rectangle" width={40} height={100}
          box={{ x: 100, y: 40, width: 40, height: 100 }} transform={{ anchor: { x: 0.5, y: 0 }, rotation: 90 }} />
        <Shape id="hand" follow="arm" start={0} duration={2} type="rectangle" width={20} height={20}
          box={{ x: 20, y: 100, width: 20, height: 20, origin: "center" }} />
      </Track>
    </Composition>
  );
}
`,
    );
    const video = await loadVideo(file);
    expect(video.state.errors).toEqual([]);
    const [view] = resolveMoments(video.state, parseMoments("1")).moments;
    const seen = describeAt(video.state, view!).seen;
    // The hand's (20, 100) in the turned arm is (20, 40) on screen.
    expect(seen.find((s) => s.id === "hand")).toMatchObject({ follow: "arm", placedAt: { x: 20, y: 40 } });
    expect(seen.find((s) => s.id === "arm")?.follow).toBeUndefined();
    const { output } = inspect(file, video.state, { at: "1" });
    expect(output).toContain(`follows "arm" (at x 20, y 40)`);
    const rows = JSON.parse(inspect(file, video.state, { json: true }).output) as { elements: { id: string }[] };
    expect(rows.elements.find((e) => e.id === "hand")).toMatchObject({ follow: "arm" });
  });

  it("says a track's depth under the camera, and the camera as that track takes it", async () => {
    const file = join(dir, "depth.tsx");
    writeFileSync(
      file,
      `import { Camera, Composition, Shape, Track } from "@uberscene/kit";
export const manifest = { assets: {} };
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Camera id="cam" x={[{ at: 0, value: 0 }, { at: 2, value: 400 }]} zoom={2}>
        <Track id="sky" layout="free" depth={3}>
          <Shape id="cloud" start={0} duration={2} type="rectangle" width={40} height={40} />
        </Track>
        <Track id="hero" layout="free">
          <Shape id="sign" start={0} duration={2} type="rectangle" width={40} height={40} />
        </Track>
      </Camera>
    </Composition>
  );
}
`,
    );
    const video = await loadVideo(file);
    expect(video.state.errors).toEqual([]);
    const [view] = resolveMoments(video.state, parseMoments("1")).moments;
    const at = describeAt(video.state, view!);
    expect(at.camera).toEqual({ x: 200, y: 0, zoom: 2, rotation: 0 });
    // A quarter of the pan, and the zoom a quarter of the way from 1 to 2.
    expect(at.seen.find((s) => s.id === "cloud")).toMatchObject({ depth: 3, view: { x: 50, y: 0, zoom: 1.25 } });
    const sign = at.seen.find((s) => s.id === "sign");
    expect(sign).toMatchObject({ camera: true });
    expect(sign).not.toHaveProperty("depth");
    expect(inspect(file, video.state, { at: "1" }).output).toContain(
      "depth 3 (the camera reaches it as x=50 y=0 zoom=1.25)",
    );
    expect(inspect(file, video.state).output).toContain("track sky (free, depth 3: the camera's move times 0.25)");
    const rows = JSON.parse(inspect(file, video.state, { json: true }).output) as { tracks: { id: string }[] };
    expect(rows.tracks.find((t) => t.id === "sky")).toMatchObject({ camera: "cam", depth: 3 });
  });
});

describe("inspect, a carousel's slides", () => {
  it("lists the slides with when each shows and its still, and says a track's slide", async () => {
    const carousel = join(dir, "carousel.tsx");
    writeFileSync(
      carousel,
      `import { Composition, Slide, Slides, Title, Track } from "@uberscene/kit";
export const manifest = { assets: {} };
export default function Video() {
  return (
    <Composition fps={30} width={1080} height={1350}>
      <Track id="chrome" layout="free">
        <Title id="brand" start={0} duration="fill">Brand</Title>
      </Track>
      <Slides duration={1}>
        <Slide id="one">
          <Track id="one-words" layout="free">
            <Title id="one-title">One</Title>
          </Track>
        </Slide>
        <Slide id="two" duration={2}>
          <Track id="two-words" layout="free">
            <Title id="two-title" start={0.5}>Two</Title>
          </Track>
        </Slide>
      </Slides>
    </Composition>
  );
}
`,
    );
    const video = await loadVideo(carousel);
    expect(video.state.errors).toEqual([]);
    const { output } = inspect(carousel, video.state, {});
    expect(output).toMatch(/^slides$/m);
    expect(output).toMatch(/^ {2}01 {2}one {2}0\.00–1\.00 {2}still at 0\.50 {2}tracks: one-words$/m);
    expect(output).toMatch(/^ {2}02 {2}two {2}1\.00–3\.00 {2}still at 2\.00 {2}tracks: two-words$/m);
    expect(output).toMatch(/track two-words \(free, slide two\)/);
    expect(output).toMatch(/track chrome \(free\)/);
    // The slides are listed once, not again as loose elements of the composition.
    expect(output).not.toMatch(/^composition$/m);
    const rows = JSON.parse(inspect(carousel, video.state, { json: true }).output) as {
      tracks: { id: string; slide?: string }[];
      slides: { id: string; number: number; start: number; end: number; still: number }[];
    };
    expect(rows.slides.map((s) => [s.id, s.number, s.start, s.end, s.still])).toEqual([
      ["one", 1, 0, 1, 0.5],
      ["two", 2, 1, 3, 2],
    ]);
    expect(rows.tracks.map((t) => [t.id, t.slide])).toEqual([
      ["chrome", undefined],
      ["one-words", "one"],
      ["two-words", "two"],
    ]);
  });
});

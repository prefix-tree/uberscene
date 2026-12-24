// The life of a soundtrack, from an editor's actions to the file: a 30 s video, music from 0, narration from 2, a
// sound effect at 5 and a second one over it, trimmed, levelled and faded. The file the actions write is opened again;
// its preview (the player's own engine, decoder and Web Audio graph, rendered offline) must sound like the MP4 it
// exports, from the start and from a seek. Every source is a tone of its own, so each is measured apart in the mix.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { buildAudioPlan } from "@uberscene/player/engine";
import {
  type ActionInput,
  type AssetManifest,
  buildSourceIndex,
  collectModule,
  Executor,
  foldToSource,
  loadModule,
  type ResolvedState,
} from "@uberscene/sdk";

import { directoryResolver, type LoadedVideo, loadVideo, renderVideo } from "../../src";
import { decodeAudio, tonePower } from "../helpers/output";
import { openSoundPage, type SoundPage } from "../helpers/sound-page";

const RATE = 48000;
const SECONDS = 30;
/** The tone each asset plays, in Hz: whole cycles in the 100 ms they are measured over, so none reads as another. */
const TONE = { film: 200, music: 440, voice: 700, hit: 1000, whoosh: 1500 } as const;
type Name = keyof typeof TONE;
/** The amplitude every tone is recorded at. */
const LEVEL = 0.15;

const sound = (channels: number, sampleRate = RATE) => ({ sampleRate, channels, streams: 1 });
const manifest = {
  assets: {
    film: {
      id: "film",
      kind: "video",
      src: "film.webm",
      duration: 30,
      fps: 30,
      width: 160,
      height: 90,
      audio: sound(1),
    },
    music: { id: "music", kind: "audio", src: "music.ogg", duration: 40, audio: sound(2) },
    voice: { id: "voice", kind: "audio", src: "voice.wav", duration: 12, audio: sound(1, 44100) },
    hit: { id: "hit", kind: "audio", src: "hit.mp3", duration: 3, audio: sound(1, 44100) },
    whoosh: { id: "whoosh", kind: "audio", src: "whoosh.wav", duration: 3, audio: sound(1) },
  },
} as unknown as AssetManifest;

const EMPTY = `import { Audio, Clip, Composition, Track } from "@uberscene/kit";

export default function Video() {
  return (
    <Composition fps={30} width={160} height={90}>
      <Track id="main">
        <Clip id="film" src="asset:film" in={0} out={30} volume={0.4} />
      </Track>
      <Track id="music" layout="free" role="music" />
      <Track id="voice" layout="free" role="dialogue" />
      <Track id="effects" layout="free" role="effects" />
    </Composition>
  );
}
`;

/** What an editor does to add the sound. */
const EDITS: ActionInput[] = [
  {
    type: "audio/add",
    params: { id: "bed", trackId: "music", src: "asset:music", place: { start: 0 }, in: 4, out: 34 },
  },
  { type: "audio/setVolume", params: { id: "bed", volume: 0.5 } },
  { type: "audio/setFade", params: { id: "bed", in: 1, out: 2 } },
  {
    type: "audio/add",
    params: { id: "say", trackId: "voice", src: "asset:voice", place: { start: 2 }, in: 1, out: 9 },
  },
  {
    type: "audio/add",
    params: { id: "hit", trackId: "effects", src: "asset:hit", place: { start: 5 }, in: 0.5, out: 2.5 },
  },
  { type: "audio/setVolume", params: { id: "hit", volume: 1.5 } },
  { type: "audio/setFade", params: { id: "hit", out: 1 } },
  { type: "audio/add", params: { id: "whoosh", trackId: "effects", src: "asset:whoosh", place: { start: 6 } } },
  { type: "audio/add", params: { id: "spare", trackId: "effects", src: "asset:whoosh", place: { start: 15 } } },
  { type: "audio/setMuted", params: { id: "spare", value: true } },
];

/** The gain each tone is heard at, at moments away from where one starts or ends. */
const HEARD: readonly (readonly [at: number, Partial<Record<Name, number>>])[] = [
  [0.5, { film: 0.4, music: 0.25 }],
  [1.8, { film: 0.4, music: 0.5 }],
  [2.2, { film: 0.4, music: 0.5, voice: 1 }],
  [4.8, { film: 0.4, music: 0.5, voice: 1 }],
  [5.2, { film: 0.4, music: 0.5, voice: 1, hit: 1.5 }],
  [6.5, { film: 0.4, music: 0.5, voice: 1, hit: 0.75, whoosh: 1 }],
  [8.5, { film: 0.4, music: 0.5, voice: 1, whoosh: 1 }],
  [9.5, { film: 0.4, music: 0.5, voice: 1 }],
  [10.5, { film: 0.4, music: 0.5 }],
  [16, { film: 0.4, music: 0.5 }],
  [29, { film: 0.4, music: 0.25 }],
];

const treeOf = (text: string) =>
  collectModule(loadModule(text) as never, {}, { index: buildSourceIndex(text) } as never);

let dir = "";
let sounds: SoundPage;
let edited: ResolvedState;
let reopened: LoadedVideo;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "uberscene-audio-"));
  const sine = (f: number, d: number, rate = RATE): string => `aevalsrc=${LEVEL}*sin(2*PI*${f}*t):s=${rate}:d=${d}`;
  const make = (...args: string[]) =>
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { cwd: dir });
  const lavfi = (graph: string) => ["-f", "lavfi", "-i", graph];
  const opus = ["-c:a", "libopus", "-b:a", "128k"];
  make(
    ...lavfi("testsrc=s=160x90:r=30:d=30"),
    ...lavfi(sine(TONE.film, 30)),
    ...["-c:v", "libvpx", "-deadline", "realtime", "-cpu-used", "8", ...opus, "film.webm"],
  );
  make(...lavfi(sine(TONE.music, 40)), "-ac", "2", "-af", "pan=stereo|c0=c0|c1=c0", ...opus, "music.ogg");
  make(...lavfi(sine(TONE.voice, 12, 44100)), "voice.wav");
  make(...lavfi(sine(TONE.hit, 3, 44100)), "-b:a", "192k", "hit.mp3");
  make(...lavfi(sine(TONE.whoosh, 3)), "whoosh.wav");

  const exec = new Executor({ tree: treeOf(EMPTY), manifest, now: () => 0 });
  for (const edit of EDITS) {
    const result = exec.execute(edit);
    expect(result, `${edit.type}: ${JSON.stringify(result)}`).toMatchObject({ ok: true });
  }
  edited = exec.state();
  const file = join(dir, "video.tsx");
  writeFileSync(file, foldToSource(EMPTY, exec.log(), edited).text);
  writeFileSync(join(dir, "video.manifest.json"), JSON.stringify(manifest));
  reopened = await loadVideo(file, { manifest: join(dir, "video.manifest.json") });

  sounds = await openSoundPage(
    dir,
    Object.fromEntries(Object.values(manifest.assets).map((a) => [a.id, (a as unknown as { src: string }).src])),
  );
}, 300_000);

afterAll(async () => {
  await sounds?.close();
  rmSync(dir, { recursive: true, force: true });
});

const preview = (from: number, seconds: number): Promise<Float32Array> =>
  sounds.preview({ source: reopened.source.text, manifest, from, seconds });

/** The gain a tone is heard at in the 100 ms around `at`: its amplitude there over the one it was recorded at. */
const gainAt = (samples: Float32Array, at: number, name: Name): number =>
  (2 * Math.sqrt(tonePower(samples, at - 0.05, at + 0.05, TONE[name]))) / LEVEL;

/** Checks every tone at every moment of `HEARD` within [from, to): what sounds at its gain, what does not as silence. */
function checkHeard(samples: Float32Array, from = 0, to = SECONDS): void {
  for (const [at, heard] of HEARD) {
    if (at - 0.05 < from || at + 0.05 > to) continue;
    for (const name of Object.keys(TONE) as Name[]) {
      const gain = gainAt(samples, at - from, name);
      expect(Math.abs(gain - (heard[name] ?? 0)), `${name} at ${at} s: heard at ${gain.toFixed(3)}`).toBeLessThan(0.05);
    }
  }
}

/** The largest difference between two stretches of sound, skipping `skip` seconds at the front. */
function worst(a: Float32Array, b: Float32Array, skip = 0): number {
  let most = 0;
  for (let i = Math.round(skip * RATE); i < Math.min(a.length, b.length); i++)
    most = Math.max(most, Math.abs((a[i] as number) - (b[i] as number)));
  return most;
}

describe("a soundtrack from an editor's actions to the MP4", () => {
  it("is written to the file and opens again as it was", () => {
    expect(reopened.state.errors).toEqual([]);
    expect(reopened.state.composition.duration).toBe(SECONDS);
    const plan = buildAudioPlan(reopened.state, 0, SECONDS);
    expect(plan).toEqual(buildAudioPlan(edited, 0, SECONDS));
    expect(plan.map((o) => [o.id, o.compStart, o.compEnd, o.bufferFrom])).toEqual([
      ["film", 0, 30, 0],
      ["bed", 0, 30, 4],
      ["say", 2, 10, 1],
      ["hit", 5, 7, 0.5],
      ["whoosh", 6, 9, 0],
    ]);
  });

  it("sounds the same in the preview, after a seek and in the exported MP4", async () => {
    const out = join(dir, "out.mp4");
    const [played, result] = await Promise.all([
      preview(0, SECONDS),
      renderVideo({ state: reopened.state, source: reopened.source, media: directoryResolver(dir, manifest), out }),
    ]);
    expect(result.warnings.filter((w) => !w.includes("UBERSCENE_ANY_CHROME"))).toEqual([]);
    const exported = decodeAudio(out);
    expect(Math.abs(exported.length / RATE - SECONDS)).toBeLessThan(0.05);
    checkHeard(played);
    checkHeard(exported);
    // AAC is lossy, so near and not equal; a millisecond of drift between the two would be ten times this.
    expect(worst(played, exported)).toBeLessThan(0.06);

    // A seek lands inside sounds already going: before the effects, in the overlap of both, and in the last fade.
    for (const from of [4.21, 6.37, 28.013]) {
      const seconds = Math.min(4, SECONDS - from);
      const sought = await preview(from, seconds);
      checkHeard(sought, from, from + seconds);
      const same = played.subarray(Math.round(from * RATE), Math.round((from + seconds) * RATE));
      expect(worst(sought, same), `from ${from} s`).toBeLessThan(0.01);
    }
  }, 300_000);
});

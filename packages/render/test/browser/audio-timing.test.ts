// A sound is heard where it was recorded, whatever file it is in: the preview's decoder and the export's are held to
// the signal each file was made from, not only to each other, from the start of the file and from the middle of it.
// A rising tone has one place it fits, unlike a steady one, so a few samples late or early shows.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { openSoundPage, type SoundPage } from "../helpers/sound-page";

const FILES: readonly (readonly [file: string, rate: number, encode: readonly string[]])[] = [
  ["sound.wav", 44100, []],
  ["sound.flac", 44100, []],
  ["lame.mp3", 44100, ["-b:a", "192k"]],
  ["mono-low-rate.mp3", 22050, ["-b:a", "64k"]],
  // A tag longer than the first read, as one with a cover is.
  ["tagged.mp3", 44100, ["-b:a", "192k", "-metadata", `title=${"a".repeat(9000)}`]],
  ["opus.ogg", 48000, ["-c:a", "libopus", "-b:a", "128k"]],
  ["vorbis.ogg", 44100, ["-c:a", "libvorbis"]],
  ["opus.webm", 48000, ["-c:a", "libopus", "-b:a", "128k"]],
  ["vorbis.webm", 44100, ["-c:a", "libvorbis"]],
  ["opus.mp4", 48000, ["-c:a", "libopus", "-b:a", "128k"]],
  ["aac.m4a", 44100, ["-c:a", "aac", "-b:a", "192k"]],
];
const LEVEL = 0.3;
const signal = (t: number): number => LEVEL * Math.sin(2 * Math.PI * (200 * t + 100 * t * t));

let dir = "";
let sounds: SoundPage;
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "uberscene-timing-"));
  for (const [file, rate, encode] of FILES)
    execFileSync(
      "ffmpeg",
      ["-v", "error", "-f", "lavfi", "-i", `aevalsrc=${LEVEL}*sin(2*PI*(200*t+100*t*t)):s=${rate}:d=6`].concat(
        encode,
        file,
      ),
      { cwd: dir },
    );
  sounds = await openSoundPage(dir, Object.fromEntries(FILES.map(([file]) => [file, file])));
}, 120_000);
afterAll(async () => {
  await sounds?.close();
  rmSync(dir, { recursive: true, force: true });
});

/** How far from the signal the sound is on average, as a share of the signal's own level. */
function error(samples: Float32Array, rate: number, from: number): number {
  let off = 0,
    all = 0;
  // Past the first 50 ms: a lossy encoder is still settling at the start of a file.
  for (let i = Math.round(rate / 20); i < samples.length; i++) {
    const want = signal(from + i / rate);
    off += ((samples[i] as number) - want) ** 2;
    all += want ** 2;
  }
  return Math.sqrt(off / all);
}

describe("where a file's sound is heard", () => {
  it.each(FILES)("%s", async (file, rate) => {
    for (const [from, to] of [
      [0, 1],
      [3.3, 4.3],
    ] as const) {
      const { preview, exported } = await sounds.decoded(file, from, to);
      // A lossy file is up to 0.05 off its signal in the right place; the faults this guards, 312 samples and more, are
      // past 1.
      expect(error(preview, rate, from), `preview from ${from} s`).toBeLessThan(0.1);
      expect(error(exported, rate, from), `export from ${from} s`).toBeLessThan(0.1);
    }
  });
});

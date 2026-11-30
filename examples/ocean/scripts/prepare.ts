// The ocean film's media: the footage and recordings in sources.ts fetched into media/ by the nature film's scripts/fetch.ts (each
// stretch only, with who made it kept in media/credits.json), the score rendered with Strudel and added on its grid, then CREDITS.md.
//
//   pnpm --filter @uberscene/example-ocean prepare-media           everything that is missing
//   pnpm --filter @uberscene/example-ocean prepare-media --music   the score again
//
// Needs PIXABAY_API_KEY and FREESOUND_API_KEY (free keys; see ../nature/scripts/fetch.ts) and ffmpeg with libvpx-vp9.
// Strudel is fetched on first use after its licence (AGPL-3.0-or-later); UBERSCENE_ACCEPT_LICENCE=strudel accepts it.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { addAsset, masterGain, renderStrudel, writeStrudelWav } from "@uberscene/render";
import type { AssetManifest } from "@uberscene/sdk";

import { type Credit, creditsTable, fetchSource } from "../../nature/scripts/fetch";
import { SCORE } from "../score";
import { FOOTAGE, SOUNDS } from "../sources";

const here = join(import.meta.dirname, "..");
const media = join(here, "media");
const manifest = join(here, "uberscene.json");
mkdirSync(media, { recursive: true });
if (!existsSync(manifest)) writeFileSync(manifest, `${JSON.stringify({ assets: {} }, null, 2)}\n`);
const onlyMusic = process.argv.includes("--music");
/** The cues, levelled louder than the places they are laid over. */
const CUES = new Set(["whoosh", "splash", "paddle"]);

/** A sound file's integrated loudness and its sample peak, from ffmpeg's EBU R128 meter (its report is on stderr). */
function measure(file: string): { lufs: number; peak: number } {
  const run = spawnSync("ffmpeg", ["-hide_banner", "-i", file, "-af", "ebur128=peak=sample", "-f", "null", "-"], {
    encoding: "utf8",
  });
  const summary = run.stderr.slice(run.stderr.lastIndexOf("Summary"));
  const lufs = Number(/I:\s+(-?[\d.]+) LUFS/.exec(summary)?.[1] ?? -70);
  const peak = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(summary)?.[1] ?? -70);
  return { lufs, peak };
}

const have = (id: string): boolean => id in (JSON.parse(readFileSync(manifest, "utf8")) as AssetManifest).assets;

/** Who made each fetched file, by asset id: kept beside the media, which is not committed either. */
const creditsFile = join(media, "credits.json");
const credits: Record<string, Credit> = existsSync(creditsFile) ? JSON.parse(readFileSync(creditsFile, "utf8")) : {};

if (!onlyMusic)
  for (const s of [...FOOTAGE, ...SOUNDS]) {
    if (have(s.id) && credits[s.id]) continue;
    process.stdout.write(`${s.id}: ${s.ref}, ${s.from}–${s.to} s\n`);
    const { file, credit } = await fetchSource(s, media);
    const added = await addAsset(file, { id: s.id, manifest, beats: false });
    credits[s.id] = credit;
    writeFileSync(creditsFile, `${JSON.stringify(credits, null, 2)}\n`);
    const { entry } = added;
    process.stdout.write(
      `${s.id}: ${entry.duration} s${entry.onset !== undefined ? `, onset ${entry.onset} s` : ""}\n`,
    );
  }

// Every recording at one loudness, so the film's volumes mean the same for each: places at -23 LUFS, cues at -18,
// raised or lowered by a plain gain that never takes a peak past -1 dBFS. Recorded levels differ by 25 dB or more.
if (!onlyMusic)
  for (const s of SOUNDS) {
    const file = join(media, `${s.id}.wav`);
    const target = CUES.has(s.id) ? -18 : -23;
    const { lufs, peak } = measure(file);
    const gain = Math.min(target - lufs, -1 - peak);
    if (Math.abs(gain) < 0.5) continue;
    const tmp = `${file}.level.wav`;
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", file, "-af", `volume=${gain.toFixed(2)}dB`, tmp]);
    renameSync(tmp, file);
    await addAsset(file, { id: s.id, manifest, beats: false });
    process.stdout.write(`${s.id}: ${lufs.toFixed(1)} LUFS, ${gain > 0 ? "+" : ""}${gain.toFixed(1)} dB\n`);
  }

if (onlyMusic || !have("score")) {
  const render = await renderStrudel(SCORE);
  // When each voice sounds: the breakdown post lights a voice's lines in score.ts while it plays.
  const events = render.events.map((e) => ({ voice: e.voice, time: e.time, duration: e.duration }));
  writeFileSync(join(media, "score-events.json"), `${JSON.stringify(events)}\n`);
  const file = join(media, "score.wav");
  writeStrudelWav(file, render, { gain: masterGain(render, -14, -1), ceiling: -1 });
  const added = await addAsset(file, { id: "score", manifest, bpm: SCORE.bpm, firstBeat: 0 });
  process.stdout.write(`score: ${added.entry.duration} s, ${render.events.length} events\n`);
}

// CREDITS.md only when every source's credit is known; otherwise the one committed stays.
const sources = [...FOOTAGE, ...SOUNDS];
if (sources.every((s) => credits[s.id])) {
  writeFileSync(
    join(here, "CREDITS.md"),
    `# Credits\n\nWritten by \`scripts/prepare.ts\` from what it fetched. The footage is from Pixabay (the Pixabay Content License) and the recordings from Freesound (CC0); none of it is committed. The score is \`score.ts\`, under the repository's licence; Strudel, which renders it, is fetched on first use.\n\n${creditsTable(sources.map((s) => credits[s.id] as Credit))}\n`,
  );
  process.stdout.write("CREDITS.md\n");
}

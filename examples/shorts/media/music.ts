// Renders the lo-fi loop under `raw-vs-edit.tsx` (`score-lofi.ts`) to `lofi.mp3` and adds it as the asset `lofi`.
//
//   UBERSCENE_ACCEPT_LICENCE=strudel pnpm --filter @uberscene/example-shorts music
//
// Strudel is fetched on first use after its licence (AGPL-3.0-or-later); the music it makes is ours.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { addAsset, masterGain, renderStrudel, writeStrudelWav } from "@uberscene/render";

import { LOFI } from "../score-lofi";

const here = import.meta.dirname;
const render = await renderStrudel(LOFI);
const scratch = mkdtempSync(join(tmpdir(), "lofi-"));
const wav = join(scratch, "lofi.wav");
writeStrudelWav(wav, render, { gain: masterGain(render, -14, -1), ceiling: -1 });
const file = join(here, "lofi.mp3");
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", "192k", file]);
rmSync(scratch, { recursive: true, force: true });
const added = await addAsset(file, { id: "lofi", manifest: join(here, "..", "uberscene.json"), bpm: LOFI.bpm, firstBeat: 0 });
process.stdout.write(`lofi: ${added.entry.duration} s, ${render.events.length} events\n`);

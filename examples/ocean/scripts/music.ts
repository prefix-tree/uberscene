// The ocean film's score rendered alone: media/score.wav at -14 LUFS (true peak under -1 dBFS) and out/score.mp3, the
// first 25 s, to listen to. Strudel is fetched on first use after its licence (AGPL-3.0-or-later);
// UBERSCENE_ACCEPT_LICENCE=strudel accepts it.
//
//   pnpm --filter @uberscene/example-ocean music
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { masterGain, renderStrudel, writeStrudelWav } from "@uberscene/render";

import { BAR, SCORE } from "../score";

const here = join(import.meta.dirname, "..");
mkdirSync(join(here, "media"), { recursive: true });
mkdirSync(join(here, "out"), { recursive: true });
const wav = join(here, "media", "score.wav");
const render = await renderStrudel(SCORE);
writeStrudelWav(wav, render, { gain: masterGain(render, -14, -1), ceiling: -1 });
const mp3 = join(here, "out", "score.mp3");
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", wav, "-t", String(12.5 * BAR), "-b:a", "256k", mp3]);
process.stdout.write(`${wav}, ${mp3}: ${render.events.length} events\n`);

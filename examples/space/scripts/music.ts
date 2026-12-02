// Renders both of LIFTOFF's scores into media/ and adds them on their grid: `score-acid` and `score-ambient`.
//
//   pnpm --filter @uberscene/example-space music
//
// Strudel is fetched on first use after its licence (AGPL-3.0-or-later); UBERSCENE_ACCEPT_LICENCE=strudel accepts it.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { addAsset, masterGain, renderStrudel, writeStrudelWav } from "@uberscene/render";

import { ACID_SCORE } from "../score-acid";
import { AMBIENT } from "../score-ambient";

const here = join(import.meta.dirname, "..");
const media = join(here, "media");
const manifest = join(here, "uberscene.json");
mkdirSync(media, { recursive: true });
if (!existsSync(manifest)) writeFileSync(manifest, `${JSON.stringify({ assets: {} }, null, 2)}\n`);

for (const [id, score] of [
  ["score-acid", ACID_SCORE],
  ["score-ambient", AMBIENT],
] as const) {
  const render = await renderStrudel(score);
  const file = join(media, `${id}.wav`);
  writeStrudelWav(file, render, { gain: masterGain(render, -14, -1), ceiling: -1 });
  const added = await addAsset(file, { id, manifest, bpm: score.bpm, firstBeat: 0 });
  process.stdout.write(`${id}: ${added.entry.duration} s, ${render.events.length} events\n`);
}

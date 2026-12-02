// Renders `raw-vs-edit.tsx` in versions to compare, each with some of its three elements on (and the music, but for one), into out/ as MP4s:
// `pnpm --filter @uberscene/example-shorts variants`, or name some (`variants plain all`). It plays the short as the
// site has it rendered, so run `pnpm render hundred-videos` first.
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { directoryResolver, loadVideo, renderStill, renderVideo } from "@uberscene/render";

const here = import.meta.dirname;
const out = join(here, "out");
mkdirSync(out, { recursive: true });
const short = join(here, "..", "..", "docs", "public", "shorts", "hundred-videos.webm");

const VARIANTS: Record<string, { crop: boolean; prompt: boolean; timeline: boolean; music: boolean }> = {
  plain: { crop: false, prompt: false, timeline: false, music: true },
  crop: { crop: true, prompt: false, timeline: false, music: true },
  prompt: { crop: false, prompt: true, timeline: false, music: true },
  timeline: { crop: false, prompt: false, timeline: true, music: true },
  all: { crop: true, prompt: true, timeline: true, music: true },
  "all-no-music": { crop: true, prompt: true, timeline: true, music: false },
};
/** The seconds a still of each is taken at, for a sheet to compare them by. */
const STILLS = [1.5, 4, 8, 12, 20, 36];

const only = process.argv.slice(2);
for (const [name, props] of Object.entries(VARIANTS)) {
  if (only.length > 0 && !only.includes(name)) continue;
  const video = await loadVideo(join(here, "raw-vs-edit.tsx"), { manifest: join(here, "uberscene.json"), props });
  if (video.state.errors.length > 0)
    throw new Error(`${name}: ${video.state.errors.map((e) => `${e.id}: ${e.message}`).join("; ")}`);
  const media = directoryResolver(join(here, "media"), video.manifest, { "hundred-videos-short": short });
  const result = await renderVideo({
    state: video.state,
    media,
    out: join(out, `raw-vs-edit-${name}.mp4`),
    quality: "high",
    source: video.source,
  });
  for (const w of result.warnings) process.stderr.write(`${name}: warning: ${w}\n`);
  for (const time of STILLS)
    await renderStill({
      state: video.state,
      media,
      out: join(out, `raw-vs-edit-${name}-${time}.jpg`),
      time,
      source: video.source,
    });
  process.stdout.write(`${name}: ${result.frames} frames, ${(result.wallMs / 1000).toFixed(1)} s\n`);
}

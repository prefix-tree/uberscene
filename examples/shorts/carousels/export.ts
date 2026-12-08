// Exports the carousels as PNG slides, one a `<Slide>` of each file, into out/carousel-<post>-<n>.png:
// `pnpm --filter @uberscene/example-shorts carousels`, or name some (`carousels ai-edit`). The MrBeast posts play the
// short as the site has it rendered, so run `pnpm render hundred-videos` first.
import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { directoryResolver, loadVideo, renderStill } from "@uberscene/render";
import { slideStillTime } from "@uberscene/sdk";

const here = import.meta.dirname;
const project = join(here, "..");
const out = join(project, "out");
mkdirSync(out, { recursive: true });
const short = join(project, "..", "..", "docs", "public", "shorts", "hundred-videos.webm");

const POSTS = ["ai-edit", "clip-anatomy", "code-edit"];

const only = process.argv.slice(2);
for (const post of POSTS) {
  if (only.length > 0 && !only.includes(post)) continue;
  const video = await loadVideo(join(here, `${post}.tsx`), { manifest: join(project, "uberscene.json") });
  if (video.state.errors.length > 0)
    throw new Error(`${post}: ${video.state.errors.map((e) => `${e.id}: ${e.message}`).join("; ")}`);
  const media = directoryResolver(join(project, "media"), video.manifest, { "hundred-videos-short": short });
  const slides = video.state.slides ?? [];
  for (const slide of slides)
    await renderStill({
      state: video.state,
      media,
      out: join(out, `carousel-${post}-${slide.number}.png`),
      time: slideStillTime(slide, video.state.composition.rate),
      source: video.source,
    });
  process.stdout.write(`${post}: ${slides.length} slides\n`);
}

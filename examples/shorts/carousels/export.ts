// Exports the carousels as PNG slides, one a `<Slide>` of each file, into out/carousel-<post>-<n>.png:
// `pnpm --filter @uberscene/example-shorts carousels`, or name some (`carousels ai-edit`). The MrBeast posts play the
// short as the site has it rendered, so run `pnpm render hundred-videos` first. One post from the command line:
// `uberscene carousels/ai-edit.tsx --slides --asset hundred-videos-short=<the rendered short>`.
import { join } from "node:path";

import { directoryResolver, loadVideo, renderSlides } from "@uberscene/render";

const here = import.meta.dirname;
const project = join(here, "..");
const short = join(project, "..", "..", "docs", "public", "shorts", "hundred-videos.webm");

const POSTS = ["ai-edit", "clip-anatomy", "code-edit"];

const only = process.argv.slice(2);
for (const post of POSTS) {
  if (only.length > 0 && !only.includes(post)) continue;
  const video = await loadVideo(join(here, `${post}.tsx`), { manifest: join(project, "uberscene.json") });
  if (video.state.errors.length > 0)
    throw new Error(`${post}: ${video.state.errors.map((e) => `${e.id}: ${e.message}`).join("; ")}`);
  const slides = await renderSlides({
    state: video.state,
    source: video.source,
    media: directoryResolver(join(project, "media"), video.manifest, { "hundred-videos-short": short }),
    dir: join(project, "out"),
    name: `carousel-${post}`,
  });
  process.stdout.write(`${post}: ${slides.length} slides\n`);
}

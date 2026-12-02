import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import generate, { mediaDir } from "../../../player/e2e/gen-media";

/** Where the media page (media.html) reads its files: the app's public folder, git-ignored. */
const here = join(import.meta.dirname, "..", "public", "media");

/** The player's test media, made with ffmpeg if it is not there yet, copied for the media page. */
export default function setup(): void {
  generate();
  mkdirSync(here, { recursive: true });
  for (const name of ["bars.webm", "tone.ogg"]) {
    const to = join(here, name);
    if (!existsSync(to)) copyFileSync(join(mediaDir, name), to);
  }
}

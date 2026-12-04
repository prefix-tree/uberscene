// The film's pictures: NASA photographs from the NASA Image and Video Library, and the Moon's surface from NASA's
// Scientific Visualization Studio, all public domain. Each is read from its original, scaled with ffmpeg to at most
// 2048 pixels a side and written into media/ as a JPEG, then added to the manifest. CREDITS.md lists them.
//
//   pnpm --filter @uberscene/example-armstrong pictures
//
// Needs ffmpeg. It skips a file that is already there.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import { addAsset } from "@uberscene/render";

const here = join(import.meta.dirname, "..");
const media = join(here, "media");
mkdirSync(media, { recursive: true });

/** The asset id the film uses, and the photograph's id in the NASA library. */
const PHOTOS = {
  helmet: "104-KSC-66C-1872",
  recovery: "s66-18613",
  llrv: "s69-37036",
  inlm: "as11-37-5528",
  control: "S69-39817",
  portrait64: "s64-31452",
} as const;

/** The Moon's colour map (LRO), from the Scientific Visualization Studio's CGI Moon Kit. */
const MOON = "https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_poles_2k.tif";

/** The largest JPEG the library has of a photograph. */
async function original(nasaId: string): Promise<string> {
  const response = await fetch(`https://images-api.nasa.gov/asset/${encodeURIComponent(nasaId)}`);
  if (!response.ok) throw new Error(`${nasaId}: the NASA library answered ${response.status}`);
  const listing = (await response.json()) as { collection: { items: { href: string }[] } };
  const files = listing.collection.items.map((item) => item.href.replace("http://", "https://"));
  const found = ["~large.jpg", "~orig.jpg", "~medium.jpg"].flatMap((end) => files.filter((f) => f.endsWith(end)))[0];
  if (!found) throw new Error(`${nasaId}: no JPEG in the NASA library`);
  return found;
}

async function picture(id: string, url: string): Promise<void> {
  const file = join(media, `${id}.jpg`);
  if (!existsSync(file)) {
    const scale = "scale='min(2048,iw)':'min(2048,ih)':force_original_aspect_ratio=decrease";
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", encodeURI(url), "-vf", scale, "-q:v", "3", file]);
  }
  await addAsset(file, { manifest: join(here, "uberscene.json"), id });
  process.stdout.write(`${id}\n`);
}

for (const [id, nasaId] of Object.entries(PHOTOS)) await picture(id, await original(nasaId));
await picture("moon", MOON);

// The film's pictures and the room's materials: NASA photographs from the NASA Image and Video Library, all public
// domain. Each is read from its original, scaled with ffmpeg to at most 2048 pixels a side and written into media/ as
// a JPEG, then added to the manifest. The landing itself is NASA's 16mm film from the lander's window, kept as sheets
// of its frames. CREDITS.md lists them.
//
//   pnpm --filter @uberscene/example-armstrong pictures
//
// Needs ffmpeg. It skips a file that is already there.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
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
  fullmoon: "as11-44-6667",
  eagle: "as11-44-6581",
} as const;

/** The part of a photograph the film keeps, as an ffmpeg crop, where it shows much more than its subject. */
const CROPS: Partial<Record<keyof typeof PHOTOS, string>> = {
  // The lander is a third of its frame; the rest is black sky and the Moon's edge.
  eagle: "crop=iw*0.6:ih*0.6:iw*0.29:ih*0.19",
};

/**
 * What the room is made of, kept as the files they are: the film names each by its file (`asset:capsule.glb`).
 * NASA's model of the Gemini spacecraft; a studio's light and a table's wood from Poly Haven (CC0).
 */
const POLY_HAVEN = "https://dl.polyhaven.org/file/ph-assets";
const FILES = {
  "capsule.glb": "https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/3D%20Models/Gemini/Gemini.glb",
  "studio.hdr": `${POLY_HAVEN}/HDRIs/hdr/1k/studio_small_08_1k.hdr`,
  "wood.jpg": `${POLY_HAVEN}/Textures/jpg/2k/wood_table_001/wood_table_001_diff_2k.jpg`,
  "wood-rough.jpg": `${POLY_HAVEN}/Textures/jpg/2k/wood_table_001/wood_table_001_rough_2k.jpg`,
  "wood-normal.jpg": `${POLY_HAVEN}/Textures/jpg/2k/wood_table_001/wood_table_001_nor_gl_2k.jpg`,
} as const;

async function download(name: string, url: string): Promise<void> {
  const file = join(media, name);
  if (!existsSync(file)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${name}: ${new URL(url).host} answered ${response.status}`);
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  process.stdout.write(`${name}\n`);
}

/** The largest JPEG the library has of a photograph; its scan as it is, when a part of it is to be cropped out. */
async function original(nasaId: string, scan = false): Promise<string> {
  const response = await fetch(`https://images-api.nasa.gov/asset/${encodeURIComponent(nasaId)}`);
  if (!response.ok) throw new Error(`${nasaId}: the NASA library answered ${response.status}`);
  const listing = (await response.json()) as { collection: { items: { href: string }[] } };
  const files = listing.collection.items.map((item) => item.href.replace("http://", "https://"));
  const ends = scan ? ["~orig.jpg", "~large.jpg"] : ["~large.jpg", "~orig.jpg", "~medium.jpg"];
  const found = ends.flatMap((end) => files.filter((f) => f.endsWith(end)))[0];
  if (!found) throw new Error(`${nasaId}: no JPEG in the NASA library`);
  return found;
}

async function picture(id: string, url: string, crop?: string): Promise<void> {
  const file = join(media, `${id}.jpg`);
  if (!existsSync(file)) {
    const scale = "scale='min(2048,iw)':'min(2048,ih)':force_original_aspect_ratio=decrease";
    const filter = crop ? `${crop},${scale}` : scale;
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", encodeURI(url), "-vf", filter, "-q:v", "3", file]);
  }
  await addAsset(file, { manifest: join(here, "uberscene.json"), id });
  process.stdout.write(`${id}\n`);
}

for (const [id, nasaId] of Object.entries(PHOTOS) as [keyof typeof PHOTOS, string][]) {
  const crop = CROPS[id];
  await picture(id, await original(nasaId, crop !== undefined), crop);
}
for (const [name, url] of Object.entries(FILES)) await download(name, url);

/**
 * The landing, as the camera in the lander's right window filmed it at six frames a second: its last 68 seconds, to
 * touchdown, from NASA's transfer of the mission's onboard film (the Internet Archive's copy). Each frame is cropped
 * upright from the picture, and 48 of them make a sheet, eight across; the film shows one at a time.
 */
const LANDING = {
  film: "https://archive.org/download/Apollo1116mmOnboardFilm/apollo11_6_1.mp4",
  from: 2120,
  length: 68,
  frames: "fps=6,crop=270:480:380:0,tile=8x6",
  sheets: 9,
} as const;

function landing(): void {
  const last = join(media, `landing-${LANDING.sheets}.jpg`);
  if (!existsSync(last)) {
    const cut = ["-ss", String(LANDING.from), "-i", LANDING.film, "-t", String(LANDING.length)];
    const sheets = join(media, "landing-%d.jpg");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...cut, "-vf", LANDING.frames, "-q:v", "3", sheets]);
  }
  process.stdout.write(`landing-1.jpg to landing-${LANDING.sheets}.jpg\n`);
}
landing();

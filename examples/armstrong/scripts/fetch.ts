// The film's pictures and the room's materials: NASA photographs from the NASA Image and Video Library, and the Moon's surface from NASA's
// Scientific Visualization Studio, all public domain. Each is read from its original, scaled with ffmpeg to at most
// 2048 pixels a side and written into media/ as a JPEG, then added to the manifest. CREDITS.md lists them.
//
//   pnpm --filter @uberscene/example-armstrong pictures
//
// Needs ffmpeg. It skips a file that is already there.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from "@gltf-transform/extensions";
import draco3d from "draco3dgltf";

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

const LANDER =
  "https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/3D%20Models/Apollo%20Lunar%20Module/Apollo%20Lunar%20Module.glb";

async function download(name: string, url: string): Promise<void> {
  const file = join(media, name);
  if (!existsSync(file)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${name}: ${new URL(url).host} answered ${response.status}`);
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  process.stdout.write(`${name}\n`);
}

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
for (const [name, url] of Object.entries(FILES)) await download(name, url);

/** NASA's lunar module is packed with Draco, which the film's loader does not read: write it again without. */
async function lander(): Promise<void> {
  const file = join(media, "lander.glb");
  if (!existsSync(file)) {
    const response = await fetch(LANDER);
    if (!response.ok) throw new Error(`lander.glb: ${new URL(LANDER).host} answered ${response.status}`);
    const io = new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({ "draco3d.decoder": await draco3d.createDecoderModule() });
    const model = await io.readBinary(new Uint8Array(await response.arrayBuffer()));
    for (const extension of model.getRoot().listExtensionsUsed()) {
      if (extension instanceof KHRDracoMeshCompression) extension.dispose();
    }
    writeFileSync(file, await io.writeBinary(model));
  }
  process.stdout.write("lander.glb\n");
}
await lander();

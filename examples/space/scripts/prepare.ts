// LIFTOFF's media: the footage in sources.ts read from Wikimedia Commons (each stretch only), the whooshes and hits made
// by UberScene's sound kit, both scores rendered with Strudel, then CREDITS.md.
//
//   pnpm --filter @uberscene/example-space prepare-media   everything that is missing
//   pnpm --filter @uberscene/example-space music           the scores again, after a change to score-*.ts
//
// Needs ffmpeg with libvpx-vp9, and no key: Commons is open, and the sounds are made here. A `local` source is a clip
// supplied by hand: put it in media/ as <id>.webm (the liftoff film's own copy is taken when it is there).
// Strudel is fetched on first use after its licence (AGPL-3.0-or-later); UBERSCENE_ACCEPT_LICENCE=strudel accepts it.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { addAsset, makeSound, soundWav } from "@uberscene/render";
import type { AssetManifest } from "@uberscene/sdk";

import { CUES, FOOTAGE } from "../sources";

const here = join(import.meta.dirname, "..");
const media = join(here, "media");
const manifest = join(here, "uberscene.json");
mkdirSync(media, { recursive: true });
if (!existsSync(manifest)) writeFileSync(manifest, `${JSON.stringify({ assets: {} }, null, 2)}\n`);
const have = (id: string): boolean => id in (JSON.parse(readFileSync(manifest, "utf8")) as AssetManifest).assets;

/** Commons asks automated clients to say who they are. */
const UA = "uberscene-example/0.1 (https://github.com/prefix-tree/uberscene)";
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Where a file lives on upload.wikimedia.org, from the md5 of its name: its 1080p transcode, else its original. */
function urls(file: string): string[] {
  const name = encodeURIComponent(file.replaceAll(" ", "_"));
  const h = createHash("md5").update(file.replaceAll(" ", "_")).digest("hex");
  const dir = `${h[0]}/${h.slice(0, 2)}`;
  return [
    `https://upload.wikimedia.org/wikipedia/commons/transcoded/${dir}/${name}/${name}.1080p.vp9.webm`,
    `https://upload.wikimedia.org/wikipedia/commons/${dir}/${name}`,
  ];
}

/**
 * A Commons file, read whole in one request into media/.commons/ (Commons answers 429 to the many small reads a seek
 * makes), and kept there, so the stretches of one file are cut from one read. Waits longer after each 429.
 */
async function download(file: string): Promise<string> {
  const cache = join(media, ".commons");
  mkdirSync(cache, { recursive: true });
  const out = join(cache, `${createHash("md5").update(file).digest("hex").slice(0, 12)}.webm`);
  if (existsSync(out)) return out;
  for (let attempt = 0; attempt < 8; attempt++) {
    for (const url of urls(file)) {
      const r = await fetch(url, { headers: { "User-Agent": UA } });
      if (r.ok) {
        writeFileSync(`${out}.part`, Buffer.from(await r.arrayBuffer()));
        renameSync(`${out}.part`, out);
        return out;
      }
      await r.body?.cancel();
      if (r.status === 429) break;
    }
    process.stdout.write(`  Commons is busy; waiting ${attempt + 1} min\n`);
    await sleep(60_000 * (attempt + 1));
  }
  throw new Error(`${file}: Commons kept answering 429; run it again later`);
}

for (const s of FOOTAGE) {
  const out = join(media, `${s.id}.webm`);
  if (!existsSync(out)) {
    if (s.file === "local") {
      const theirs = join(here, "..", "liftoff", "media", `${s.id}.webm`);
      if (!existsSync(theirs)) throw new Error(`${s.id}: put ${s.what} in media/${s.id}.webm (it is not fetched)`);
      copyFileSync(theirs, out);
    } else {
      process.stdout.write(`${s.id}: ${s.file}, ${s.from}–${s.to} s\n`);
      const whole = await download(s.file);
      execFileSync(
        "ffmpeg",
        [
          ...["-v", "error", "-y", "-ss", String(s.from), "-i", whole, "-t", String(s.to - s.from), "-an"],
          ...["-vf", "scale=-2:'min(1080,ih)':flags=lanczos,fps=30"],
          ...["-c:v", "libvpx-vp9", "-crf", "24", "-b:v", "0", "-g", "30", "-deadline", "good", "-cpu-used", "4"],
          ...["-row-mt", "1", "-pix_fmt", "yuv420p", "-f", "webm", `${out}.part`],
        ],
        { stdio: "inherit" },
      );
      // Written under another name and moved, so a read cut off half way is made again next time.
      renameSync(`${out}.part`, out);
    }
  }
  if (!have(s.id)) await addAsset(out, { id: s.id, manifest, beats: false });
}

// The cues, made in code: nothing to fetch and nothing to credit.
for (const c of CUES) {
  if (have(c.id)) continue;
  const file = join(media, `${c.id}.wav`);
  writeFileSync(file, soundWav(makeSound(c.sound, c.seed !== undefined ? { seed: c.seed } : {})));
  const { entry } = await addAsset(file, { id: c.id, manifest, beats: false });
  process.stdout.write(
    `${c.id}: ${c.sound}, ${entry.duration} s${entry.onset !== undefined ? `, onset ${entry.onset} s` : ""}\n`,
  );
}

if (!have("score-techno") || !have("score-ambient")) await import("./music");

// The credits, from each file's page on Commons.
const credits = join(here, "CREDITS.md");
if (!existsSync(credits)) {
  const fetched = FOOTAGE.filter((s) => s.file !== "local");
  const query = new URLSearchParams({
    action: "query",
    titles: [...new Set(fetched.map((s) => `File:${s.file}`))].join("|"),
    prop: "imageinfo",
    iiprop: "extmetadata|url",
    iiextmetadatafilter: "LicenseShortName|Artist",
    format: "json",
  });
  type Page = {
    title: string;
    imageinfo?: { descriptionurl: string; extmetadata: Record<string, { value: string }> }[];
  };
  let pages: Record<string, Page> = {};
  for (let attempt = 0; attempt < 5 && Object.keys(pages).length === 0; attempt++) {
    const r = await fetch(`https://commons.wikimedia.org/w/api.php?${query}`, { headers: { "User-Agent": UA } });
    if (r.ok) pages = ((await r.json()) as { query: { pages: Record<string, Page> } }).query.pages;
    else await sleep(15_000 * (attempt + 1));
  }
  // Tags out until none is left (one pass leaves `<script>` from `<<b>script>`), then any stray angle bracket.
  const plain = (html = ""): string => {
    let text = html;
    for (let before = ""; before !== text; ) {
      before = text;
      text = text.replace(/<[^<>]*>/g, "");
    }
    return text.replace(/[<>]/g, "").replace(/\s+/g, " ").trim();
  };
  const cell = (t: string) => t.replaceAll("|", "\\|");
  const rows = fetched.map((s) => {
    const info = Object.values(pages).find((p) => p.title === `File:${s.file}`)?.imageinfo?.[0];
    const m = info?.extmetadata ?? {};
    return `| \`${s.id}\` | [${cell(s.file)}](${info?.descriptionurl ?? "https://commons.wikimedia.org/"}), ${s.from}–${s.to} s | ${cell(s.what)} | ${cell(plain(m.Artist?.value) || "NASA")} | ${cell(plain(m.LicenseShortName?.value) || "?")} |`;
  });
  const local = FOOTAGE.filter((s) => s.file === "local").map((s) => `\`${s.id}\``);
  writeFileSync(
    credits,
    `# Credits\n\nThe footage, from Wikimedia Commons, written by \`scripts/prepare.ts\`; none of it is committed.${local.length ? ` ${local.join(", ")} ${local.length === 1 ? "is" : "are"} supplied by whoever builds the film, not taken from Commons.` : ""} The whooshes and hits are made by UberScene's sound kit. The scores are \`score-techno.ts\` and \`score-ambient.ts\`, under the repository's licence; Strudel, which renders them, is fetched on first use.\n\n| Asset | File | What it shows | Author | Licence |\n|---|---|---|---|---|\n${rows.join("\n")}\n`,
  );
  process.stdout.write("CREDITS.md\n");
}

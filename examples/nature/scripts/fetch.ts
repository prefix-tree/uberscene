// Fetches one stretch of a Pixabay video or a Freesound recording into media/, for prepare.ts (this film's and the ocean film's): the API says where the
// file is and who made it, ffmpeg reads only the seconds kept (it seeks before reading) and writes VP9 WebM for footage
// or a 48 kHz WAV for a sound. The file is written under another name and moved, so a fetch cut off half way is made
// again next time.
//
// Needs PIXABAY_API_KEY (pixabay.com/api/docs) and FREESOUND_API_KEY (freesound.org/apiv2/apply), both free. The keys
// are read from the environment only: never written to a file, and taken out of any error before it is shown.
import { execFileSync } from "node:child_process";
import { renameSync, rmSync } from "node:fs";
import { join } from "node:path";

/** A stretch of a library's file a film uses. The ocean film's sources.ts uses it too. */
export interface Source {
  /** The asset id the film uses. */
  readonly id: string;
  /** `pixabay:<id>` or `freesound:<id>`. */
  readonly ref: string;
  /** The seconds of the original to keep. */
  readonly from: number;
  readonly to: number;
  readonly what: string;
}

/** Who made a fetched file, and where its licence is shown: what CREDITS.md is written from. */
export interface Credit {
  readonly id: string;
  readonly title: string;
  readonly page: string;
  readonly author: string;
  readonly licence: string;
  readonly library: "pixabay" | "freesound";
  readonly from: number;
  readonly to: number;
}

/** The file to read, and its credit. */
interface Found {
  readonly url: string;
  readonly kind: "video" | "audio";
  readonly credit: Omit<Credit, "id" | "from" | "to">;
}

function key(name: "PIXABAY_API_KEY" | "FREESOUND_API_KEY", where: string): string {
  const k = process.env[name]?.trim();
  if (!k) throw new Error(`${name} is not set: get a free key at ${where}`);
  return k;
}

/** Text from an API's field, with every tag taken out (even one split by another) and no angle bracket left. */
function plain(text: string): string {
  let s = text;
  for (let last = ""; last !== s; ) {
    last = s;
    s = s.replace(/<[^<>]*>/g, "");
  }
  return s.replace(/[<>]/g, "").trim();
}

/** Asks an API, retrying a busy or failed answer; the key is taken out of any error. */
async function ask(url: string, secret: string, headers: Record<string, string> = {}): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { headers });
      if (r.ok) return await r.json();
      if (attempt >= 3 || (r.status < 500 && r.status !== 429))
        throw new Error(`${new URL(url).host} answered ${r.status}`);
    } catch (e) {
      if (attempt >= 3) throw new Error(String(e instanceof Error ? e.message : e).replaceAll(secret, "…"));
    }
    await new Promise((done) => setTimeout(done, 1000 * attempt));
  }
}

/** Pixabay: the smallest rendition at least 1080 high (the largest when none is), and its author. */
async function pixabay(id: string): Promise<Found> {
  const k = key("PIXABAY_API_KEY", "https://pixabay.com/api/docs/");
  const body = (await ask(`https://pixabay.com/api/videos/?${new URLSearchParams({ key: k, id })}`, k)) as {
    hits: {
      pageURL: string;
      tags: string;
      user: string;
      name?: string;
      videos: Record<string, { url: string; height: number }>;
    }[];
  };
  const hit = body.hits[0];
  if (!hit) throw new Error(`Pixabay has no video ${id}`);
  const renditions = ["tiny", "small", "medium", "large"].flatMap((s) => (hit.videos[s]?.url ? [hit.videos[s]] : []));
  const file = renditions.find((v) => v.height >= 1080) ?? renditions[renditions.length - 1];
  if (!file) throw new Error(`Pixabay's video ${id} has no file`);
  const title =
    hit.name?.trim() ||
    hit.tags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(", ");
  return {
    url: file.url,
    kind: "video",
    credit: {
      title: plain(title),
      page: hit.pageURL,
      author: plain(hit.user),
      licence: "Pixabay Content License",
      library: "pixabay",
    },
  };
}

/** Freesound: its high-quality MP3 preview. Only CC0 is taken; anything else is refused. */
async function freesound(id: string): Promise<Found> {
  const k = key("FREESOUND_API_KEY", "https://freesound.org/apiv2/apply");
  const s = (await ask(`https://freesound.org/apiv2/sounds/${id}/?fields=name,username,license,url,previews`, k, {
    Authorization: `Token ${k}`,
  })) as { name: string; username: string; license: string; url: string; previews?: Record<string, string> };
  if (!/publicdomain\/zero/.test(s.license)) throw new Error(`freesound:${id} is not CC0 (${s.license})`);
  const url = s.previews?.["preview-hq-mp3"];
  if (!url) throw new Error(`freesound:${id} has no preview`);
  return {
    url,
    kind: "audio",
    credit: {
      title: plain(s.name.replace(/\.(wav|mp3|flac|aiff?|ogg)$/i, "")),
      page: s.url,
      author: plain(s.username),
      licence: "CC0",
      library: "freesound",
    },
  };
}

/** ffmpeg reads the library's server itself; behind a proxy it takes it from http_proxy, for https too. */
function ffmpeg(args: readonly string[]): void {
  const proxy = process.env.http_proxy ?? process.env.HTTP_PROXY ?? process.env.https_proxy ?? process.env.HTTPS_PROXY;
  execFileSync("ffmpeg", args, {
    stdio: ["ignore", "inherit", "inherit"],
    env: proxy ? { ...process.env, http_proxy: proxy } : process.env,
  });
}

/** Fetches a source's stretch into `dir`: returns the file written and its credit. */
export async function fetchSource(s: Source, dir: string): Promise<{ file: string; credit: Credit }> {
  const [library, id = ""] = s.ref.split(":");
  const found = library === "pixabay" ? await pixabay(id) : library === "freesound" ? await freesound(id) : null;
  if (!found) throw new Error(`${s.ref}: no library "${library}"`);
  const file = join(dir, `${s.id}.${found.kind === "video" ? "webm" : "wav"}`);
  const part = `${file}.part`;
  const input = ["-v", "error", "-xerror", "-y", "-ss", String(s.from), "-i", found.url, "-t", String(s.to - s.from)];
  const output =
    found.kind === "audio"
      ? ["-vn", "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", "-f", "wav", part]
      : [
          ...[
            "-vf",
            "scale=-2:'min(1080,ih)':flags=lanczos",
            "-c:v",
            "libvpx-vp9",
            "-crf",
            "28",
            "-b:v",
            "0",
            "-g",
            "30",
          ],
          ...["-deadline", "good", "-cpu-used", "4", "-c:a", "libopus", "-b:a", "160k", "-ar", "48000"],
          ...["-row-mt", "1", "-pix_fmt", "yuv420p", "-f", "webm", part],
        ];
  // A library's server can cut a read short: ffmpeg then stops on the error (-xerror), and the stretch is read again.
  for (let attempt = 1; ; attempt++) {
    try {
      ffmpeg([...input, ...output]);
      break;
    } catch (e) {
      rmSync(part, { force: true });
      if (attempt >= 3) throw e;
    }
  }
  renameSync(part, file);
  return { file, credit: { ...found.credit, id: s.id, from: s.from, to: s.to } };
}

/** The credits as a Markdown table, one row an asset. */
export function creditsTable(credits: readonly Credit[]): string {
  const cell = (t: string) => t.replaceAll("|", "\\|");
  const rows = [...credits]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(
      (c) =>
        `| \`${c.id}\` | [${cell(c.title)}](${c.page}), ${c.from}–${c.to} s | ${cell(c.author)} | ${cell(c.licence)} | ${c.library} |`,
    );
  return ["| Asset | Source | Author | Licence | Library |", "|---|---|---|---|---|", ...rows].join("\n");
}

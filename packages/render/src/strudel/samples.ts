// What a Strudel score plays besides its synths: sample maps (a drum machine, the Dirt samples) and the General MIDI
// soundfonts (`gm_epiano1`…). The render's page asks for them as Strudel would, and every request it makes off its own
// server is answered by Node from a cache on disk: the page never reaches the network itself, a render sounds the same
// every time, and it works offline once each file it plays has been fetched once.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";

/** The sample maps strudel.cc loads before a score: the Dirt samples, the drum machines (`.bank()`) and the piano. */
export const STRUDEL_SAMPLES: readonly string[] = [
  "github:tidalcycles/dirt-samples",
  "https://raw.githubusercontent.com/felixroos/dough-samples/main/tidal-drum-machines.json",
  "https://raw.githubusercontent.com/felixroos/dough-samples/main/piano.json",
];

/**
 * The hosts the render's page may have Node fetch for it: where the default sample maps, their files and the General
 * MIDI soundfonts live. A score's own maps add their hosts (`sampleHosts`).
 */
const SAMPLE_HOSTS: readonly string[] = ["raw.githubusercontent.com", "felixroos.github.io"];

/** The hosts a score may fetch from: the defaults and the host of each map it names by URL. */
export function sampleHosts(maps: readonly string[] = []): Set<string> {
  const hosts = new Set(SAMPLE_HOSTS);
  for (const map of maps) {
    if (!/^https:\/\//.test(map)) continue;
    hosts.add(new URL(map).hostname);
  }
  return hosts;
}

/**
 * The URL the page asked for, when Node may fetch it: `https:` on one of `hosts`, with no credentials in it. Anything
 * else is refused, so a score cannot have the render reach a local address or another host.
 */
export function allowedSampleUrl(raw: string, hosts: ReadonlySet<string>): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || !hosts.has(url.hostname)) return null;
  return url.href;
}

/** Fetches a URL; replaced in tests. */
export type SampleFetcher = (url: string) => Promise<Response>;

/** A file the page asked for: its bytes and type. */
export interface CachedFile {
  readonly body: Buffer;
  readonly contentType: string;
}

const TYPES: Record<string, string> = {
  ".json": "application/json",
  ".js": "text/javascript",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".flac": "audio/flac",
};

/** The type a file is served as, from its name; the bytes are what the page decodes, so a guess is enough. */
export function contentTypeOf(url: string): string {
  return TYPES[extname(new URL(url).pathname).toLowerCase()] ?? "application/octet-stream";
}

/** A file from the cache, or fetched once and kept. Each is named by its URL's hash. */
export async function cachedFetch(url: string, dir: string, fetcher: SampleFetcher = fetch): Promise<CachedFile> {
  const file = join(dir, createHash("sha256").update(url).digest("hex"));
  const contentType = contentTypeOf(url);
  if (existsSync(file)) return { body: readFileSync(file), contentType };
  const r = await fetcher(url);
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  const body = Buffer.from(await r.arrayBuffer());
  mkdirSync(dir, { recursive: true });
  // Written whole, then moved into place: a render stopped part way never leaves half a file.
  writeFileSync(`${file}.part`, body);
  renameSync(`${file}.part`, file);
  return { body, contentType };
}

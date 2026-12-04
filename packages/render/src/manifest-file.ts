// Where a project's asset manifest is: `uberscene.json`, found from a folder upward the way a formatter finds its
// settings, so a command needs no `--manifest` and videos in subfolders share one. `manifest.json` is the older
// name; it is read only in the folder asked about, because other tools keep a file of that name too.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import type { AssetManifest } from "@uberscene/sdk";

import { writeAtomically } from "./atomic";

/** The manifest's file name. */
export const MANIFEST_FILE = "uberscene.json";
/** The older name, still read beside a video and still written where one exists. */
export const OLD_MANIFEST_FILE = "manifest.json";
/** The name before the rename to UberScene, still found the same way. */
const LEGACY_MANIFEST_FILE = "cutcraft.json";

export interface FoundManifest {
  /** The manifest file, when one was found. */
  readonly path?: string;
  /** Every folder looked in, nearest first. */
  readonly checked: readonly string[];
}

/** The nearest `uberscene.json` from `from` upward; failing that, a `manifest.json` in `from` itself. */
export function findManifest(from: string): FoundManifest {
  const start = resolve(from);
  const checked: string[] = [];
  for (let dir = start; ; dir = dirname(dir)) {
    checked.push(dir);
    for (const name of [MANIFEST_FILE, LEGACY_MANIFEST_FILE]) {
      const candidate = join(dir, name);
      if (existsSync(candidate)) return { path: candidate, checked };
    }
    if (dirname(dir) === dir) break;
  }
  const old = join(start, OLD_MANIFEST_FILE);
  return existsSync(old) ? { path: old, checked } : { checked };
}

/**
 * The folders media may be in when none is named: the video's own, then the manifest's, then `media/` beside the
 * manifest.
 */
export function mediaFolders(videoDir: string, manifestPath: string | undefined): string[] {
  const folders = [resolve(videoDir)];
  if (manifestPath) {
    const home = dirname(resolve(manifestPath));
    for (const dir of [home, join(home, "media")]) if (!folders.includes(dir)) folders.push(dir);
  }
  return folders;
}

/**
 * Changes the manifest at `path` (a new one when there is none): it is read again just before the write, so a command
 * that spent seconds probing does not put back what another wrote meanwhile, and written whole beside it, then renamed
 * over it, so a crash never leaves half a file.
 */
export async function updateManifest(
  path: string,
  change: (manifest: AssetManifest) => AssetManifest,
): Promise<AssetManifest> {
  const current = existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as AssetManifest) : { assets: {} };
  const next = change(current);
  // Its own partial name: two `add` runs at once must not write into one partial file.
  const partial = `${path}.${process.pid}-${randomBytes(4).toString("hex")}.partial`;
  await writeAtomically(path, new TextEncoder().encode(`${JSON.stringify(next, null, 2)}\n`), partial);
  return next;
}

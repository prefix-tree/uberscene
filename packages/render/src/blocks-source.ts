// Where `uberscene blocks add` gets a block from: the ones shipped with the CLI, by name, or one from outside, by its
// GitHub path, URL or file. An outside block is only read as text here. Evaluating it (to read its `meta`) would run
// its code with this process's rights, before anyone could have looked at it.
import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

import { ALLOWED_IMPORTS } from "@uberscene/sdk";

import { findBlock } from "./blocks";

/** A block's text and what adding it needs to know. */
export interface BlockText {
  readonly name: string;
  readonly text: string;
  /** The component it exports, to place inside a `<Layer>`. */
  readonly component: string;
  /** Seconds it takes; only a shipped block's is known without running it. */
  readonly length?: number;
  /** Where an outside block came from, as the manifest records it; absent for a shipped one. */
  readonly source?: string;
  /** Whether it came over the network. */
  readonly downloaded: boolean;
  /** Packages it imports that a video is not offered by default: `--import` offers them. */
  readonly packages: readonly string[];
}

export interface FetchBlockOptions {
  /** The folder a file's path is from, and that its record is written relative to. */
  readonly root: string;
  /** The folder a file's path is typed from, when it is not `root`. */
  readonly cwd?: string;
  /** Where the shipped blocks are read from; default this package. */
  readonly shipped?: string;
  readonly fetch?: typeof fetch;
}

const MAX_BYTES = 256 * 1024;
const TIMEOUT_MS = 30_000;
const SOURCES =
  "a shipped block's name, a GitHub path (owner/repo/path, with #ref for a branch, tag or commit), an https URL or a file (./my-block.tsx)";

/** Whether `spec` names a block from outside rather than a shipped one. */
function isOutside(spec: string): boolean {
  return isFile(spec) || spec.includes("/") || spec.endsWith(".tsx");
}

/** The block `spec` names. Nothing outside the CLI's own blocks is evaluated. */
export async function fetchBlock(spec: string, options: FetchBlockOptions): Promise<BlockText> {
  if (!isOutside(spec)) {
    const block = findBlock(spec, options.shipped);
    const text = readFileSync(join(block.dir, "block.tsx"), "utf8");
    return {
      name: spec,
      text,
      component: block.component,
      length: block.length,
      downloaded: false,
      packages: [],
    };
  }
  if (isFile(spec) || !spec.includes("/")) {
    const given = resolve(options.cwd ?? options.root, spec);
    const file = existsSync(given) && statSync(given).isDirectory() ? join(given, "block.tsx") : given;
    const name = nameOf(file.split(sep).join("/"), spec);
    if (!existsSync(file)) throw new Error(`${spec}: there is no block at ${file}`);
    const path = relative(options.root, file).split(sep).join("/");
    const source = isAbsolute(path) || path.startsWith("../") ? path : `./${path}`;
    return { name, source, downloaded: false, ...readText(readFileSync(file, "utf8"), spec) };
  }
  const url = urlOf(spec);
  const name = nameOf(decodeURIComponent(url.pathname), spec);
  return { name, source: spec, downloaded: true, ...readText(await download(url, options.fetch ?? fetch), spec) };
}

function isFile(spec: string): boolean {
  return spec.startsWith("./") || spec.startsWith("../") || isAbsolute(spec);
}

/** The address of a block's text: a URL as given, or the raw file behind a GitHub path or page. */
export function urlOf(spec: string): URL {
  if (/^https?:\/\//.test(spec)) {
    const url = new URL(spec);
    if (!isSafe(url)) throw new Error(`${spec}: a block is downloaded over https`);
    const page = /^\/([^/]+)\/([^/]+)\/(?:blob|tree)\/([^/]+)\/?(.*)$/.exec(url.pathname);
    if (url.hostname === "github.com" && page)
      return rawUrl(page[1] as string, page[2] as string, page[3] as string, page[4] as string);
    return url;
  }
  const [path = "", ...after] = spec.split("#");
  const ref = after.join("#") || "HEAD";
  const [owner, repo, ...rest] = path.replace(/\/$/, "").split("/");
  const parts = [owner, repo, ...rest];
  if (!owner || !repo || parts.some((p) => !p || p === "." || p === ".." || !/^[\w.@ -]+$/.test(p)))
    throw new Error(`"${spec}" is not a block's address: give ${SOURCES}`);
  return rawUrl(owner, repo, ref, rest.map(encodeURIComponent).join("/"));
}

function rawUrl(owner: string, repo: string, ref: string, path: string): URL {
  const trimmed = path.replace(/\/$/, "");
  const file = /\.[a-z]+$/i.test(trimmed) ? trimmed : trimmed ? `${trimmed}/block.tsx` : "block.tsx";
  return new URL(`https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${file}`);
}

/** https, or plain http on this machine (a registry someone is trying out). */
function isSafe(url: URL): boolean {
  return url.protocol === "https:" || (url.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(url.hostname));
}

/** The block's name from its address: the file's, or its folder's when the file is `block.tsx`. */
function nameOf(path: string, spec: string): string {
  if (!path.endsWith(".tsx"))
    throw new Error(
      `${spec}: a block is one .tsx file that exports a React component, and this names ${basename(path)}`,
    );
  const file = basename(path, ".tsx");
  const name = file === "block" ? basename(dirname(path)) : file;
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name))
    throw new Error(`${spec}: "${name}" cannot name a block: use lowercase letters, digits and dashes`);
  return name;
}

async function download(url: URL, get: typeof fetch): Promise<string> {
  let response: Response;
  try {
    response = await get(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    throw new Error(`cannot download the block: ${url} (${error instanceof Error ? error.message : String(error)})`);
  }
  if (!response.ok) throw new Error(`cannot download the block: ${url} answered ${response.status}`);
  if (response.url && !isSafe(new URL(response.url)))
    throw new Error(`cannot download the block: ${url} redirects to ${response.url}, which is not https`);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) throw new Error(`${url} is over ${MAX_BYTES / 1024} KB, too large for a block`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** The component and the packages a block's text names, without running it. */
function readText(text: string, spec: string): Pick<BlockText, "text" | "component" | "packages"> {
  if (/^\s*<(!doctype|html)/i.test(text)) throw new Error(`${spec} is a web page, not a block's source`);
  const component =
    /^export\s+(?:async\s+)?function\s+([A-Z]\w*)/m.exec(text)?.[1] ??
    /^export\s+const\s+([A-Z]\w*[a-z]\w*)\s*[=:]/m.exec(text)?.[1];
  if (!component)
    throw new Error(`${spec} exports no component by name (export function MyBlock), so it cannot be placed`);
  const imported = new Set<string>();
  for (const m of text.matchAll(/^\s*(?:import|export)\b(?!\s+type\b)[^"';]*?\bfrom\s*["']([^"']+)["']/gm))
    imported.add(m[1] as string);
  for (const m of text.matchAll(/^\s*import\s*["']([^"']+)["']/gm)) imported.add(m[1] as string);
  const own = [...imported].find((s) => s.startsWith("."));
  if (own) throw new Error(`${spec} imports "${own}": a block is one file, so its own modules would be left behind`);
  return { text, component, packages: [...imported].filter((s) => !(s in ALLOWED_IMPORTS)) };
}

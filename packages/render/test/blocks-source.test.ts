// Blocks from outside the CLI: where each kind of address leads, that adding one never runs it, and that an update
// follows the source it came from.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { AssetManifest } from "@uberscene/sdk";

import { addBlock, placeBlock, updateBlocks } from "../src/blocks-add";
import { urlOf } from "../src/blocks-source";
import { loadVideo } from "../src/load";

const scratch = join(import.meta.dirname, ".tmp", "blocks-source");
const project = join(scratch, "project");
const manifestPath = join(project, "uberscene.json");
const videoPath = join(project, "video.tsx");
const ran = join(scratch, "ran");

const VIDEO = `import { Composition, Track } from "@uberscene/kit";

export default function Video() {
  return (
    <Composition fps={30} width={1080} height={1920}>
      <Track id="graphics" layout="free" />
    </Composition>
  );
}
`;
const PING = `import { useT } from "@uberscene/kit";

export const meta = { title: "Ping", length: 2.5 };

export function Ping({ label = "ping" }: { label?: string }) {
  return <b style={{ opacity: useT() }}>{label}</b>;
}
`;
const SPEC = "someone/video-blocks/ping#v2";
const URL_OF_SPEC = "https://raw.githubusercontent.com/someone/video-blocks/v2/ping/block.tsx";

/** A `fetch` that serves these texts and answers 404 to anything else. */
const serve = (texts: Record<string, string>): typeof fetch =>
  (async (url: URL | string) => {
    const text = texts[String(url)];
    return new Response(text ?? "not found", { status: text === undefined ? 404 : 200 });
  }) as typeof fetch;

beforeEach(() => {
  rmSync(scratch, { recursive: true, force: true });
  mkdirSync(project, { recursive: true });
  writeFileSync(manifestPath, `${JSON.stringify({ assets: {} }, null, 2)}\n`);
  writeFileSync(videoPath, VIDEO);
});
afterEach(() => rmSync(scratch, { recursive: true, force: true }));

const recorded = () => (JSON.parse(readFileSync(manifestPath, "utf8")) as AssetManifest).blocks;

describe("a block's address", () => {
  it.each([
    ["someone/blocks/ping", "https://raw.githubusercontent.com/someone/blocks/HEAD/ping/block.tsx"],
    [SPEC, URL_OF_SPEC],
    ["someone/blocks/a/ping.tsx#feat/x", "https://raw.githubusercontent.com/someone/blocks/feat/x/a/ping.tsx"],
    [
      "https://github.com/someone/blocks/blob/main/a/ping.tsx",
      "https://raw.githubusercontent.com/someone/blocks/main/a/ping.tsx",
    ],
    [
      "https://github.com/someone/blocks/tree/main/ping",
      "https://raw.githubusercontent.com/someone/blocks/main/ping/block.tsx",
    ],
    ["https://example.com/r/ping.tsx", "https://example.com/r/ping.tsx"],
    ["http://localhost:3000/ping.tsx", "http://localhost:3000/ping.tsx"],
  ])("%s", (spec, url) => {
    expect(String(urlOf(spec))).toBe(url);
  });

  it("refuses plain http and a path that climbs", () => {
    expect(() => urlOf("http://example.com/ping.tsx")).toThrow(/downloaded over https/);
    expect(() => urlOf("someone/blocks/../../other/ping")).toThrow(/is not a block's address/);
  });
});

describe("addBlock from outside", () => {
  it("copies a downloaded block without running it, and records where it came from", async () => {
    const text = `import { writeFileSync } from "node:fs";\nwriteFileSync(${JSON.stringify(ran)}, "");\nglobalThis.process.exitCode = 9;\n${PING}`;
    const added = await addBlock(SPEC, { cwd: project, fetch: serve({ [URL_OF_SPEC]: text }) });
    expect(added).toMatchObject({
      name: "ping",
      status: "copied",
      component: "Ping",
      from: SPEC,
      downloaded: true,
      packages: ["node:fs"],
    });
    expect(readFileSync(join(project, "blocks", "ping.tsx"), "utf8")).toBe(text);
    expect(recorded()?.ping?.source).toBe(SPEC);
    expect(existsSync(ran)).toBe(false);
    expect(process.exitCode).not.toBe(9);
  });

  it("places a downloaded block only once its copy was there to be read", async () => {
    const options = { cwd: project, fetch: serve({ [URL_OF_SPEC]: PING }) };
    const placement = { video: videoPath, track: "graphics", at: "1" };
    await expect(placeBlock(await addBlock(SPEC, options), placement)).rejects.toThrow(
      /copied to .*ping\.tsx but not placed.*Read the copy/,
    );
    expect(readFileSync(videoPath, "utf8")).toBe(VIDEO);

    const placed = await placeBlock(await addBlock(SPEC, options), placement);
    expect(placed.layer).toContain('<Layer id="ping" start={1} duration={2.5}>');
    expect(readFileSync(videoPath, "utf8")).toContain('import { Ping } from "./blocks/ping";');
    expect((await loadVideo(videoPath)).state.errors).toEqual([]);

    const changed = { ...options, fetch: serve({ [URL_OF_SPEC]: `${PING}// new\n` }) };
    await expect(placeBlock(await addBlock(SPEC, { ...changed, force: true }), placement)).rejects.toThrow(
      /but not placed/,
    );
  });

  it("takes a file or a folder of your own and places it at once, asking for a length it does not give", async () => {
    mkdirSync(join(scratch, "shared", "ping"), { recursive: true });
    writeFileSync(join(scratch, "shared", "ping", "block.tsx"), PING);
    writeFileSync(join(scratch, "shared", "plain.tsx"), "export const Plain = () => <i>plain</i>;\n");
    const ping = await addBlock("../shared/ping", { cwd: project });
    expect(recorded()?.ping?.source).toBe("../shared/ping/block.tsx");
    await placeBlock(ping, { video: videoPath, track: "graphics", at: "0" });
    const plain = await addBlock("../shared/plain.tsx", { cwd: project });
    await expect(placeBlock(plain, { video: videoPath, track: "graphics", at: "3" })).rejects.toThrow(
      /does not say how long it takes.*--duration/,
    );
    await placeBlock(plain, { video: videoPath, track: "graphics", at: "3", duration: 1 });
    expect((await loadVideo(videoPath)).state.errors).toEqual([]);
  });

  it("says what is wrong with a source, and writes nothing", async () => {
    const url = "https://example.com/r/ping.tsx";
    const add = (text: string) => addBlock(url, { cwd: project, fetch: serve({ [url]: text }) });
    await expect(addBlock(url, { cwd: project, fetch: serve({}) })).rejects.toThrow(/answered 404/);
    await expect(add("<!doctype html><p>sign in</p>")).rejects.toThrow(/is a web page/);
    await expect(add("export const meta = {};\n")).rejects.toThrow(/exports no component by name/);
    await expect(add(`import { x } from "./parts";\n${PING}`)).rejects.toThrow(
      /imports "\.\/parts": a block is one file/,
    );
    await expect(add(`import {\n  x,\n} from "../parts";\n${PING}`)).rejects.toThrow(/a block is one file/);
    await expect(add(PING + " ".repeat(300 * 1024))).rejects.toThrow(/over 256 KB/);
    await expect(addBlock("https://example.com/r/data-chart.html", { cwd: project })).rejects.toThrow(
      /one \.tsx file .* names data-chart\.html/,
    );
    await expect(addBlock("./gone.tsx", { cwd: project })).rejects.toThrow(/there is no block at/);
    expect(recorded()).toBeUndefined();
    expect(existsSync(join(project, "blocks"))).toBe(false);
  });
});

describe("updateBlocks from outside", () => {
  it("follows the source, leaves an edited copy alone, and goes on past a source that is gone", async () => {
    const other = "https://example.com/r/pong.tsx";
    const pong = PING.replaceAll("Ping", "Pong");
    const at = (texts: Record<string, string>) => ({ cwd: project, fetch: serve(texts) });
    await addBlock(SPEC, at({ [URL_OF_SPEC]: PING }));
    await addBlock(other, at({ [other]: pong }));
    const file = join(project, "blocks", "ping.tsx");

    const next = `${PING}// next\n`;
    const results = await updateBlocks([], at({ [URL_OF_SPEC]: next }));
    expect(results.map((r) => [r.name, r.status, r.from])).toEqual([
      ["ping", "updated", SPEC],
      ["pong", "failed", other],
    ]);
    expect(results[1]?.reason).toMatch(/answered 404/);
    expect(readFileSync(file, "utf8")).toBe(next);
    expect(recorded()?.ping?.source).toBe(SPEC);
    expect(readFileSync(join(project, "blocks", "pong.tsx"), "utf8")).toBe(pong);

    writeFileSync(file, `${next}// mine\n`);
    const [edited] = await updateBlocks(["ping"], at({ [URL_OF_SPEC]: PING }));
    expect(edited?.status).toBe("edited");
    expect(edited?.diff).toContain("+// mine");
    expect(readFileSync(file, "utf8")).toContain("// mine");
  });
});

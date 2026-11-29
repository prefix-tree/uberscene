import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { allowedSampleUrl, cachedFetch, contentTypeOf, sampleHosts } from "../src/strudel/samples";

describe("cachedFetch", () => {
  it("fetches a file once and answers from the cache after", async () => {
    const dir = mkdtempSync(join(tmpdir(), "us-samples-"));
    let calls = 0;
    const fetcher = async () => {
      calls++;
      return new Response(new Uint8Array([1, 2, 3]));
    };
    const url = "https://example.test/kit/bd.wav";
    const first = await cachedFetch(url, dir, fetcher);
    const again = await cachedFetch(url, dir, fetcher);
    expect(calls).toBe(1);
    expect([...again.body]).toEqual([1, 2, 3]);
    expect(first.contentType).toBe("audio/wav");
    expect(readdirSync(dir).some((f) => f.endsWith(".part"))).toBe(false);
  });

  it("keeps nothing from a failed fetch", async () => {
    const dir = mkdtempSync(join(tmpdir(), "us-samples-"));
    await expect(
      cachedFetch("https://example.test/missing.wav", dir, async () => new Response("no", { status: 404 })),
    ).rejects.toThrow("answered 404");
    expect(existsSync(dir) ? readdirSync(dir) : []).toEqual([]);
  });
});

describe("contentTypeOf", () => {
  it("names sample, map and soundfont files by their extension", () => {
    expect(contentTypeOf("https://x.test/a/strudel.json")).toBe("application/json");
    expect(contentTypeOf("https://x.test/sound/0040_FluidR3_GM_sf2_file.js")).toBe("text/javascript");
    expect(contentTypeOf("https://x.test/piano/A4v8.mp3")).toBe("audio/mpeg");
    expect(contentTypeOf("https://x.test/blob")).toBe("application/octet-stream");
  });
});

describe("allowedSampleUrl", () => {
  const hosts = sampleHosts(["https://samples.example.test/kit.json"]);
  it("lets through https on the sample hosts and a score's own map hosts", () => {
    expect(allowedSampleUrl("https://raw.githubusercontent.com/a/b/main/strudel.json", hosts)).not.toBeNull();
    expect(allowedSampleUrl("https://felixroos.github.io/webaudiofontdata/sound/x.js", hosts)).not.toBeNull();
    expect(allowedSampleUrl("https://samples.example.test/kit/bd.wav", hosts)).not.toBeNull();
  });
  it("refuses other hosts, other schemes, credentials and what is not a URL", () => {
    expect(allowedSampleUrl("https://169.254.169.254/latest/meta-data", hosts)).toBeNull();
    expect(allowedSampleUrl("http://raw.githubusercontent.com/a.json", hosts)).toBeNull();
    expect(allowedSampleUrl("file:///etc/passwd", hosts)).toBeNull();
    expect(allowedSampleUrl("https://user:pw@raw.githubusercontent.com/a.json", hosts)).toBeNull();
    expect(allowedSampleUrl("not a url", hosts)).toBeNull();
  });
});

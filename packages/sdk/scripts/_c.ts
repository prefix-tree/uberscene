import { readFileSync } from "node:fs";

import { buildLarge } from "../fixtures/large";
import { type AssetManifest, collectModule, Executor } from "../src/index";

const sample = JSON.parse(readFileSync("fixtures/sample.manifest.json", "utf8")) as AssetManifest;
const manifest = { assets: { ...sample.assets, bed: { ...sample.assets.bed, duration: 600 } } } as AssetManifest;
const exec = new Executor({ tree: collectModule(buildLarge(200)), manifest, now: () => 0 });
const from = exec.state().items.get("c3")!.source!.in;
const g = globalThis as any;
for (let i = 0; i < 200; i++)
  exec.execute({ type: "clip/trim", params: { id: "c3", edge: "out", value: from + 0.5 + (i % 50) / 100 } });
g.__miss = 0;
g.__over = 0;
g.__missK = {};
for (let i = 0; i < 100; i++)
  exec.execute({ type: "clip/trim", params: { id: "c3", edge: "out", value: from + 0.5 + (i % 50) / 100 } });
console.log("miss/edit", g.__miss / 100, "over/edit", g.__over / 100, Object.keys(g.__missK));

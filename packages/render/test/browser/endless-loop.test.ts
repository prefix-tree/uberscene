// Code in the file that never yields holds the page's thread, so the page's own frame timeout cannot fire: the export
// must notice from Node, close Chrome and fail, rather than hang until it is killed.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { directoryResolver, loadVideo, renderStill } from "../../src";

const file = `import { Composition, Layer, Track, useLayer } from "@uberscene/kit";

function Spin() {
  const { elapsed } = useLayer();
  // Loads and draws its first second, then never returns.
  if (elapsed > 1) for (;;) {}
  return <div style={{ width: 100, height: 100, background: "red" }} />;
}

export default function Video() {
  return (
    <Composition fps={30} width={320} height={180}>
      <Track id="t" layout="free">
        <Layer id="spin" start={0} duration={3}>
          <Spin />
        </Layer>
      </Track>
    </Composition>
  );
}
`;

let dir = "";
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "uberscene-endless-"));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

it("stops an export whose file loops forever, and closes Chrome", async () => {
  const path = join(dir, "spin.tsx");
  writeFileSync(path, file);
  writeFileSync(join(dir, "uberscene.json"), JSON.stringify({ assets: {} }));
  const loaded = await loadVideo(path);
  const started = Date.now();
  await expect(
    renderStill({
      state: loaded.state,
      source: loaded.source,
      media: directoryResolver(dir, loaded.manifest),
      out: join(dir, "spin.png"),
      time: 2,
      frameTimeout: 3,
    }),
  ).rejects.toThrow(/stopped answering/);
  // The page goes unanswered for the frame timeout, and shutting down does not wait on it again.
  expect(Date.now() - started).toBeLessThan(30_000);
});

import { type AssetManifest, collectModule, Executor, loadModule } from "@uberscene/sdk";

import { barMediaOf, sourceAtPixel, stripColumns, waveColumns, wavePixels } from "../registry/editor/bar-media-math";

const file = `import { Audio, Clip, Composition, Title, Track } from "@uberscene/kit";
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="v" layout="free">
        <Clip id="c" src="asset:bars" start={0} in={2} out={8} />
        <Clip id="r" src="asset:bars" start={10} in={1} out={5} reverse />
        <Clip id="f" src="asset:bars" start={20} in={0} out={4} speed={2} />
        <Clip id="s" src="asset:silent" start={30} in={0} out={2} />
        <Clip id="i" src="asset:logo" start={40} duration={2} />
        <Title id="t" start={0} duration={1}>Hi</Title>
      </Track>
      <Track id="a" layout="free">
        <Audio id="tone" src="asset:tone" start={0} duration={4} in={1} />
      </Track>
    </Composition>
  );
}
`;

// One bin per 0.1 s; the level rises by 0.1 each second of the tone.
const peaks = Array.from({ length: 100 }, (_, i) => Math.floor(i / 10) / 10);
const manifest: AssetManifest = {
  assets: {
    bars: {
      id: "bars",
      kind: "video",
      duration: 10,
      fps: 30,
      width: 640,
      height: 360,
      audio: { sampleRate: 48000, channels: 1, streams: 1 },
    },
    silent: { id: "silent", kind: "video", duration: 2, width: 400, height: 400 },
    logo: { id: "logo", kind: "image", duration: 0, width: 128, height: 64 },
    tone: {
      id: "tone",
      kind: "audio",
      duration: 10,
      waveform: { binSeconds: 0.1, peaks, rms: peaks.map((p) => p / 2) },
    },
  },
};

const executor = () => new Executor({ tree: collectModule(loadModule(file) as never), manifest });
const snapNone = (t: number) => t;

describe("bar media", () => {
  it("knows which bars draw a filmstrip, a waveform or both, without naming kinds", () => {
    const state = executor().state();
    const c = barMediaOf(state, "c");
    expect(c).toMatchObject({ asset: "bars", picture: "video", sound: true, aspect: 640 / 360 });
    expect(barMediaOf(state, "s")).toMatchObject({ picture: "video", sound: false, aspect: 1 });
    expect(barMediaOf(state, "i")).toMatchObject({ picture: "image", sound: false, aspect: 2 });
    const tone = barMediaOf(state, "tone");
    expect(tone?.picture).toBeUndefined();
    expect(tone?.sound).toBe(true);
    expect(tone?.waveform?.binSeconds).toBe(0.1);
    expect(barMediaOf(state, "t")).toBeUndefined();
  });

  it("maps a bar's pixels to the source seconds it plays", () => {
    const state = executor().state();
    const zoom = 100;
    const c = barMediaOf(state, "c")!;
    expect(sourceAtPixel(c, 0, zoom, 0)).toBeCloseTo(2, 9);
    expect(sourceAtPixel(c, 0, zoom, 150)).toBeCloseTo(3.5, 9);
    // At twice the speed, a second of the bar is two of the source.
    const f = barMediaOf(state, "f")!;
    expect(sourceAtPixel(f, 20, zoom, 100)).toBeCloseTo(2, 9);
    expect(f.speed).toBe(2);
    // Reversed: the bar starts at the source's out and runs back to its in, so its strip is mirrored.
    const r = barMediaOf(state, "r")!;
    expect(sourceAtPixel(r, 10, zoom, 0)).toBeCloseTo(5, 9);
    expect(sourceAtPixel(r, 10, zoom, 100)).toBeCloseTo(4, 9);
    expect(sourceAtPixel(r, 10, zoom, 400)).toBeCloseTo(1, 9);
  });

  it("follows a trim from the left and a slip", () => {
    const ex = executor();
    expect(ex.execute({ type: "clip/trim", params: { id: "c", edge: "in", value: 3 } }).ok).toBe(true);
    let state = ex.state();
    const start = state.items.get("c")!.range.start.toSeconds();
    // The first frame is the new in, and a frame under the bar stays where it was on the timeline.
    expect(sourceAtPixel(barMediaOf(state, "c")!, start, 100, 0)).toBeCloseTo(3, 9);
    expect(barMediaOf(state, "c")!.sourceAt(2)).toBeCloseTo(4, 9);
    expect(ex.execute({ type: "clip/slip", params: { id: "c", delta: 0.5 } }).ok).toBe(true);
    state = ex.state();
    expect(sourceAtPixel(barMediaOf(state, "c")!, start, 100, 0)).toBeCloseTo(3.5, 9);
  });

  it("lays a filmstrip from the bar's left edge, the first picture exact and the rest on the grid", () => {
    const c = barMediaOf(executor().state(), "c")!;
    const grid = (t: number, step: number) => (step === 0 ? t : Math.round(t / step) * step);
    const cols = stripColumns({ start: 0, width: 600, zoom: 100, thumb: 80, from: 0, to: 600, media: c, snap: grid });
    expect(cols.map((col) => col.x)).toEqual([0, 80, 160, 240, 320, 400, 480, 560]);
    expect(cols[0]!.time).toBe(2);
    expect(cols[1]!.time).toBeCloseTo(Math.round(2.8 / 0.8) * 0.8, 9);
    // Only what is in view: a bar scrolled half out starts at the first picture showing.
    const seen = stripColumns({
      start: 0,
      width: 600,
      zoom: 100,
      thumb: 80,
      from: 300,
      to: 450,
      media: c,
      snap: snapNone,
    });
    expect(seen.map((col) => col.x)).toEqual([240, 320, 400]);
    expect(seen[0]!.time).toBeCloseTo(4.4, 9);
  });

  it("reads a waveform per pixel column from the manifest's summary", () => {
    const tone = barMediaOf(executor().state(), "tone")!;
    // 10 pixels a second, so a column is 0.1 s, one bin; the bar starts 1 s into the tone.
    const { peaks: p, rms } = waveColumns(tone.waveform!, tone, 0, 10, 0, 40);
    expect(p).toHaveLength(40);
    expect(p[0]).toBeCloseTo(0.1, 6);
    expect(p[15]).toBeCloseTo(0.2, 6);
    expect(p[39]).toBeCloseTo(0.4, 6);
    expect(rms[39]).toBeCloseTo(0.2, 6);
    // Zoomed out, a column takes the loudest of the bins it covers.
    const wide = waveColumns(tone.waveform!, tone, 0, 1, 0, 4);
    expect(Array.from(wide.peaks).map((v) => Math.round(v * 10) / 10)).toEqual([0.1, 0.2, 0.3, 0.4]);
  });

  it("draws a waveform as one picture: RMS solid, peak fainter, mirrored about the middle", () => {
    const px = wavePixels({ peaks: Float32Array.of(1, 0), rms: Float32Array.of(0.25, 0) }, 10, [10, 20, 30]);
    const alpha = (x: number, y: number) => px[(y * 2 + x) * 4 + 3];
    // A full peak fills the column; its RMS of 0.25 is half of it on the square-root scale.
    expect(Array.from({ length: 10 }, (_, y) => alpha(0, y))).toEqual([
      115, 115, 230, 230, 230, 230, 230, 230, 115, 115,
    ]);
    // Silence is a hairline at the middle.
    expect(Array.from({ length: 10 }, (_, y) => alpha(1, y))).toEqual([0, 0, 0, 0, 230, 230, 0, 0, 0, 0]);
    expect(Array.from(px.slice(0, 3))).toEqual([10, 20, 30]);
  });
});

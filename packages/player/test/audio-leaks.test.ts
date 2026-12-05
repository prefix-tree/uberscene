// What the audio side keeps over a long session: the decoded-sound cache stays under its cap, and a chunk that plays
// nothing leaves no node in the graph.
import { FakeAudioOutput, FakeAudioSource, flush } from "./helpers/fakes";
import { makeState } from "./helpers/state";
import { AUDIO_CACHE_S, AudioEngine, ManualClock, Transport, WebAudioOutput } from "./internal";

describe("the audio cache", () => {
  it("keeps its total when a decode fails after its entry was evicted", async () => {
    const state = makeState({ tracks: [{ id: "main", items: [] }] });
    let fail: (error: Error) => void = () => undefined;
    const engine = new AudioEngine({
      output: new FakeAudioOutput(),
      transport: new Transport(new ManualClock(), 10),
      toContextTime: (t) => t,
      state: () => state,
      audioSource: (id) => {
        const source = new FakeAudioSource(id, 2000);
        // "bad" fails only when told: by then the cache has evicted it.
        if (id === "bad")
          source.range = () =>
            new Promise((_, reject) => {
              fail = reject;
            });
        return Promise.resolve(source);
      },
      setInterval: () => 0,
      clearInterval: () => undefined,
    });
    const inside = engine as unknown as {
      buffer(occ: { asset: string; bufferFrom: number; bufferTo: number }): Promise<AudioBuffer>;
      cacheSeconds: number;
    };
    const big = AUDIO_CACHE_S * 0.75;
    void inside.buffer({ asset: "bad", bufferFrom: 0, bufferTo: big }).catch(() => undefined);
    await inside.buffer({ asset: "good", bufferFrom: 0, bufferTo: big });
    // Over the cap: the oldest, still decoding, went, and its seconds with it.
    expect(inside.cacheSeconds).toBe(big);
    await flush();
    fail(new Error("cannot decode"));
    await flush();
    expect(inside.cacheSeconds).toBe(big);
  });
});

/** Just enough of an AudioContext to count what is connected. */
function fakeContext(currentTime: number) {
  const connected = new Set<object>();
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = (extra: object = {}) => {
    const n = {
      ...extra,
      connect: (_to: object) => void connected.add(n),
      disconnect: () => void connected.delete(n),
    };
    return n;
  };
  const ctx = {
    currentTime,
    state: "running",
    destination: {},
    createGain: () => node({ gain: param() }),
    createStereoPanner: () => node({ pan: param() }),
    createBufferSource: () => node({ buffer: null, playbackRate: param(), onended: null, start() {}, stop() {} }),
  };
  return { ctx: ctx as unknown as AudioContext, connected };
}

describe("WebAudioOutput", () => {
  it("connects nothing for a chunk that arrives after its end", () => {
    const { ctx, connected } = fakeContext(10);
    const output = new WebAudioOutput(ctx);
    const master = connected.size;
    output.schedule({
      key: "late",
      buffer: {} as AudioBuffer,
      when: 5,
      offset: 0,
      duration: 2,
      playbackRate: 1,
      envelope: [{ at: 5, value: 1 }],
      pan: [{ at: 5, value: 0 }],
    });
    expect(connected.size).toBe(master);
  });
});

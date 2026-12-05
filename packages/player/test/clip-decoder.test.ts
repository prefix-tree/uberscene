import { FakeFrameSource, flush } from "./helpers/fakes";
import { childrenOf, makeState } from "./helpers/state";
import { ClipDecoder, QUEUE_MAX, QUEUE_TARGET } from "./internal";

const state = makeState({
  tracks: [
    {
      id: "main",
      items: [
        { id: "c1", kind: "clip", source: { in: 0, out: 4, asset: "a" } },
        { id: "c2", kind: "clip", source: { in: 0, out: 4, speed: 2, asset: "a" } },
        { id: "c3", kind: "clip", source: { in: 0, out: 4, asset: "a" }, props: { reverse: true } },
        {
          id: "c4",
          kind: "clip",
          source: { in: 0, out: 4, asset: "a" },
          children: [{ id: "fr", kind: "freeze", props: { at: 1.5, start: 1, duration: 0.5 } }],
        },
      ],
    },
  ],
});

function decoder(id: string, rate = 1) {
  const source = new FakeFrameSource("a");
  const p = state.items.get(id)!;
  return { source, d: new ClipDecoder(source, p, childrenOf(state, id), () => rate), p };
}

describe("ClipDecoder", () => {
  it("streams ahead into a bounded queue and closes consumed frames", async () => {
    const { source, d, p } = decoder("c1");
    await d.prime(p.range.start.toSeconds());
    await flush();
    expect(d.queued).toBeGreaterThan(0);
    expect(d.queued).toBeLessThanOrEqual(QUEUE_MAX);
    const f = await d.frameFor(p.range.start.toSeconds() + 0.5, true);
    expect(f!.timestamp).toBeCloseTo(0.5);
    d.advance(p.range.start.toSeconds() + 0.5);
    await flush();
    expect(source.closedCount).toBeGreaterThanOrEqual(14);
    expect(source.live.size).toBeLessThanOrEqual(QUEUE_MAX + 1);
    d.dispose();
    expect(source.live.size).toBe(0);
  });

  it("ends a read-ahead quietly when disposed under it, as an input that closes rejects the pending read", async () => {
    const source = new FakeFrameSource("a");
    const p = state.items.get("c1")!;
    let release: (error: Error) => void = () => undefined;
    // The stream yields nothing until the decoder is disposed, then fails the way a disposed input does.
    source.stream = async function* () {
      await new Promise<never>((_, reject) => {
        release = reject;
      });
      yield* [];
    };
    const d = new ClipDecoder(source, p, childrenOf(state, "c1"), () => 1);
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on("unhandledRejection", onUnhandled);
    void d.prime(p.range.start.toSeconds());
    await flush();
    d.dispose();
    release(new Error("Input has been disposed."));
    await flush();
    await new Promise((r) => setTimeout(r, 0));
    process.off("unhandledRejection", onUnhandled);
    expect(unhandled).toEqual([]);
  });

  it("drops frames at double speed", async () => {
    const { source, d, p } = decoder("c2");
    await d.prime(p.range.start.toSeconds());
    await flush();
    const f = await d.frameFor(p.range.start.toSeconds() + 0.25, true);
    expect(f!.timestamp).toBeCloseTo(0.5);
    expect(source.closedCount).toBeGreaterThanOrEqual(14);
    expect(d.mode).toBe("forward");
  });

  it("switches to seek mode above the speed threshold", async () => {
    const { source, d, p } = decoder("c1", 8);
    expect(d.mode).toBe("seek");
    await d.prime(p.range.start.toSeconds());
    const f = await d.frameFor(p.range.start.toSeconds() + 1, true);
    expect(f!.timestamp).toBeCloseTo(1);
    expect(source.streamsStarted).toBe(0);
  });

  it("follows an edit to the clip's speed, from streaming to seeking and back", async () => {
    const fast = makeState({
      tracks: [{ id: "main", items: [{ id: "c1", kind: "clip", source: { in: 0, out: 4, speed: 8, asset: "a" } }] }],
    });
    const { source, d, p } = decoder("c1");
    const start = p.range.start.toSeconds();
    await d.prime(start);
    await flush();
    expect(d.mode).toBe("forward");
    expect(source.streamsStarted).toBe(1);
    d.update(fast.items.get("c1")!, childrenOf(fast, "c1"));
    expect(d.mode).toBe("seek");
    // At 8x the source runs at 8 s a second: the frame is fetched where it is, not streamed to.
    const f = await d.frameFor(start + 0.25, true);
    expect(f!.timestamp).toBeCloseTo(2);
    expect(d.queued).toBe(0);
    // Back to 1x: the stream starts again from the head at once, not once the head is a second past the old frame.
    d.update(p, childrenOf(state, "c1"));
    expect(d.mode).toBe("forward");
    await d.frameFor(start + 0.3, true);
    expect(source.streamsStarted).toBe(2);
    await flush();
    expect(d.queued).toBeGreaterThan(0);
  });

  it("in seek mode, a wait for one time does not take the frame of a seek still running for another", async () => {
    const { source, d, p } = decoder("c1", 8);
    const start = p.range.start.toSeconds();
    const pending: (() => void)[] = [];
    const frameAt = source.frameAt.bind(source);
    source.frameAt = (t: number) => new Promise((ok) => pending.push(() => void frameAt(t).then(ok)));
    const first = d.frameFor(start + 1, true);
    const second = d.frameFor(start + 2, true);
    let done = false;
    void second.then(() => {
      done = true;
    });
    // Each seek answers when released: release whatever is asked until the second wait is answered.
    for (let i = 0; i < 10 && !done; i++) {
      for (const release of pending.splice(0)) release();
      await flush();
    }
    expect((await first)!.timestamp).toBeCloseTo(1);
    expect((await second)!.timestamp).toBeCloseTo(2);
  });

  it("holds the frame at a freeze's new time once it moves, and lets a removed freeze's frame go", async () => {
    const at = (time: number | null) =>
      makeState({
        tracks: [
          {
            id: "main",
            items: [
              {
                id: "c",
                kind: "clip",
                source: { in: 0, out: 4, asset: "a" },
                children:
                  time === null ? [] : [{ id: "fr", kind: "freeze", props: { at: time, start: 1, duration: 1 } }],
              },
            ],
          },
        ],
      });
    const one = at(1);
    const source = new FakeFrameSource("a");
    const p = one.items.get("c")!;
    const d = new ClipDecoder(source, p, childrenOf(one, "c"), () => 1);
    const inFreeze = p.range.start.toSeconds() + 1.5;
    expect((await d.frameFor(inFreeze, true))!.timestamp).toBeCloseTo(1);
    const two = at(2);
    d.update(two.items.get("c")!, childrenOf(two, "c"));
    expect((await d.frameFor(inFreeze, true))!.timestamp).toBeCloseTo(2);
    const held = [...source.live].filter((f) => f.timestamp === 2);
    expect(held.length).toBeGreaterThan(0);
    const none = at(null);
    d.update(none.items.get("c")!, childrenOf(none, "c"));
    await flush();
    expect(held.filter((f) => source.live.has(f))).toEqual([]);
    d.dispose();
  });

  it("serves descending frames in reverse", async () => {
    const { d, p } = decoder("c3");
    await d.prime(p.range.start.toSeconds());
    const a = await d.frameFor(p.range.start.toSeconds() + 0.1, true);
    const b = await d.frameFor(p.range.start.toSeconds() + 0.2, true);
    const c = await d.frameFor(p.range.start.toSeconds() + 1.5, true);
    expect(a!.timestamp).toBeCloseTo(3.9);
    expect(b!.timestamp).toBeCloseTo(3.8);
    expect(c!.timestamp).toBeCloseTo(2.5);
    expect(d.mode).toBe("reverse");
  });

  it("steps backward through a reversed clip one frame at a time, every step on its own frame", async () => {
    const { source, d, p } = decoder("c3");
    await d.prime(p.range.start.toSeconds());
    // Half a frame into each step, so the frame that covers the source time is unambiguous.
    for (let k = 0; k < 119; k++) {
      const t = p.range.start.toSeconds() + (k + 0.5) / source.fps;
      const st = d.sourceTime(t);
      const f = await d.frameFor(t, true);
      expect({ k, timestamp: f!.timestamp }).toEqual({ k, timestamp: Math.floor(st * source.fps) / source.fps });
    }
  });

  it("stops loading reverse windows at the in point when the windows hold no frames", async () => {
    const { source, d, p } = decoder("c3");
    source.stream = async function* () {
      source.streamsStarted++;
      yield* [];
    };
    await d.prime(p.range.start.toSeconds());
    for (let k = 0; k < 20; k++) await d.frameFor(p.range.start.toSeconds() + k * 0.25, true);
    // Each empty window moves the low a second down: four of them reach the in point of a 4 s clip.
    expect(source.streamsStarted).toBe(4);
  });

  it("retains exactly one frame per freeze", async () => {
    const { source, d, p } = decoder("c4");
    await d.prime(p.range.start.toSeconds());
    const a = await d.frameFor(p.range.start.toSeconds() + 1.2, true);
    const b = await d.frameFor(p.range.start.toSeconds() + 1.4, true);
    expect(a).toBe(b);
    expect(a!.timestamp).toBe(1.5);
    expect(source.retains).toBe(1);
    expect(source.frameAtCalls.filter((t) => t === 1.5)).toHaveLength(1);
    // The hold is inserted: 0.1 s after it ends the clip is 0.1 s past where it stopped.
    const after = await d.frameFor(p.range.start.toSeconds() + 1.6, true);
    expect(after!.timestamp).toBeCloseTo(1.1);
  });

  it("returns the stale frame while a slow stream catches up", async () => {
    const { source, d, p } = decoder("c1");
    source.slow = true;
    await d.prime(p.range.start.toSeconds());
    const stale = await d.frameFor(p.range.start.toSeconds() + 0.5, false);
    expect(stale!.timestamp).toBe(0);
    source.release(30);
    await flush();
    let fresh = await d.frameFor(p.range.start.toSeconds() + 0.5, false);
    for (let i = 0; i < 10 && fresh!.timestamp < 0.5; i++) {
      d.advance(p.range.start.toSeconds() + 0.5);
      await flush(2);
      fresh = await d.frameFor(p.range.start.toSeconds() + 0.5, false);
    }
    expect(fresh!.timestamp).toBeCloseTo(0.5);
  });

  it("lets a slow reseek land while playback runs on behind, instead of restarting it every tick", async () => {
    const { source, d, p } = decoder("c1");
    const start = p.range.start.toSeconds();
    await d.prime(start);
    await flush();
    // Every seek from here takes longer than a frame: it answers only when released.
    const pending: (() => void)[] = [];
    const frameAt = source.frameAt.bind(source);
    source.frameAt = (t: number) => {
      source.frameAtCalls.push(t);
      return new Promise((ok) => pending.push(() => void frameAt(t).then(ok)));
    };
    const calls = source.frameAtCalls.length;
    // The head is now well past the queue: each tick at 30 fps finds the decoder behind.
    for (let i = 0; i < 10; i++) await d.frameFor(start + 2 + i / 30, false);
    expect(source.frameAtCalls.length - calls).toBe(1);
    for (const release of pending.splice(0)) release();
    await flush();
    const f = await d.frameFor(start + 2 + 10 / 30, false);
    expect(f!.timestamp).toBeGreaterThanOrEqual(2);
  });

  it("fetches the exact frame when waiting after a jump back", async () => {
    const { d, p } = decoder("c1");
    await d.prime(p.range.start.toSeconds() + 2);
    const f = await d.frameFor(p.range.start.toSeconds() + 1, true);
    expect(f!.timestamp).toBeCloseTo(1);
  });

  it("picks the frame for an exact n/fps time when container timestamps are rounded to the millisecond", async () => {
    class RoundedSource extends FakeFrameSource {
      override async *stream(from: number, to: number) {
        for await (const f of super.stream(from, to)) {
          const ms = Math.round(f.timestamp * 1000) / 1000;
          yield Object.assign(f, { timestamp: ms });
        }
      }
      override async frameAt(t: number) {
        const f = await super.frameAt(t);
        return f ? Object.assign(f, { timestamp: Math.round(f.timestamp * 1000) / 1000 }) : f;
      }
    }
    const source = new RoundedSource("a");
    const p = state.items.get("c1")!;
    const d = new ClipDecoder(source, p, childrenOf(state, "c1"), () => 1);
    await d.prime(p.range.start.toSeconds());
    await flush();
    // 2/30 = 0.0666…, the frame is stamped 0.067: without a tolerance the previous frame (0.033) is drawn.
    const f = await d.frameFor(p.range.start.toSeconds() + 2 / 30, true);
    expect(f!.timestamp).toBe(0.067);
    const g = await d.frameFor(p.range.start.toSeconds() + 5 / 30, true);
    expect(g!.timestamp).toBe(0.167);
    d.dispose();
  });

  it("with exact, waits for a slow frame instead of drawing a stale one", async () => {
    const { source, d, p } = decoder("c1");
    await d.prime(p.range.start.toSeconds());
    await flush();
    source.slow = true;
    const slow = d.frameFor(p.range.start.toSeconds() + 1, true, true);
    let settled = false;
    void slow.then(() => {
      settled = true;
    });
    await flush(3);
    expect(settled).toBe(false);
    source.release(40);
    const f = await slow;
    expect(f!.timestamp).toBeCloseTo(1);
    d.dispose();
  });

  it("with wait, does not settle for the previous frame when the time lands a hair before the next one", async () => {
    // At 1.5x a source time lands exactly on a frame boundary, and float error puts it just below (0.2666… minus a
    // hair for the frame at 8/30). That frame is the one to pick (it is within PICK_EPS), but the frame before it
    // still "covers" the time by its duration. When the queue is full and ends with that earlier frame, the next one
    // is not decoded yet, and the wait must not end with the earlier frame.
    const { d, p } = decoder("c1");
    await d.prime(p.range.start.toSeconds());
    await flush();
    expect(d.queued).toBe(QUEUE_TARGET); // frames 0 to 7
    const f = await d.frameFor(p.range.start.toSeconds() + 8 / 30 - 1e-9, true, true);
    expect(f!.timestamp).toBeCloseTo(8 / 30, 9);
    d.dispose();
  });
});

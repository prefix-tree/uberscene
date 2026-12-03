// Motion blur in the preview (#226): the moments a frame averages, the canvas's own few while playing, and the paused
// preview's blurred frame, which anything that moves the play head, plays or edits takes away.
import { type MotionBlur, shutterTimes } from "@uberscene/kit/schema";
import type { ResolvedState } from "@uberscene/sdk/resolver";

import {
  FakeAudioOutput,
  FakeAudioSource,
  FakeFrameSource,
  fakeResolver,
  flush,
  recorderContext,
} from "./helpers/fakes";
import { makeState } from "./helpers/state";
import {
  type BlurSurface,
  captureWarnings,
  frameShutter,
  ManualClock,
  PLAYING_SAMPLES,
  PlayerCore,
  playingShutter,
  SETTLE_MS,
} from "./internal";

const plain = makeState({
  tracks: [{ id: "main", items: [{ id: "c1", kind: "clip", source: { in: 0, out: 4, asset: "a" } }] }],
});

/** `state` with `<Composition motionBlur>`. */
function blurred(state: ResolvedState, blur: MotionBlur): ResolvedState {
  const comp = state.items.get(state.composition.id)!;
  const items = new Map(state.items);
  items.set(comp.id, { ...comp, props: { ...comp.props, motionBlur: blur } } as typeof comp);
  return { ...state, items };
}

const BLUR: MotionBlur = { shutterAngle: 180, samples: 8 };

describe("the shutter", () => {
  it("opens the paused frame on the export's moments", () => {
    const state = blurred(plain, BLUR);
    for (const t of [0, 0.5, 1.2345, 3.99]) expect(frameShutter(state, t, BLUR)).toEqual(shutterTimes(t, 30, BLUR, 4));
    expect(frameShutter(state, 0.5, BLUR)).toHaveLength(8);
  });

  it("takes at most three of them while playing, across the same open shutter", () => {
    const state = blurred(plain, BLUR);
    expect(PLAYING_SAMPLES).toBe(3);
    expect(playingShutter(state, 0.5, BLUR)).toEqual(shutterTimes(0.5, 30, { ...BLUR, samples: 3 }, 4));
    expect(playingShutter(state, 0.5, { shutterAngle: 90, samples: 2 })).toHaveLength(2);
  });
});

function fakeSurface() {
  const calls: string[] = [];
  const surface = {
    mode: "live" as "live" | "held" | "blurred",
    ctx: {},
    root: {},
    canvas: {},
    calls,
    live() {
      if (surface.mode !== "live") calls.push("live");
      surface.mode = "live";
    },
    hold() {
      calls.push("hold");
      surface.mode = "held";
    },
    restore() {},
    show() {
      calls.push("show");
      surface.mode = "blurred";
    },
    fit: () => false,
    dispose() {},
  };
  return surface;
}

function setup(state: ResolvedState, options: { previewMotionBlur?: boolean } = {}) {
  const clock = new ManualClock();
  const rafQueue: (() => void)[] = [];
  const timers: { fn: () => void; ms: number }[] = [];
  const made: { t: number; blur: MotionBlur }[] = [];
  const core = new PlayerCore({
    state,
    media: fakeResolver(["a", "b"]),
    clock,
    audioOutput: new FakeAudioOutput(),
    toContextTime: (t) => t,
    frameSourceFactory: (id) => new FakeFrameSource(id),
    audioSourceFactory: (id) => new FakeAudioSource(id),
    createCanvas: (w, h) => {
      const r = recorderContext();
      (r.canvas as { width: number; height: number }).width = w;
      (r.canvas as { width: number; height: number }).height = h;
      return r.canvas as unknown as OffscreenCanvas;
    },
    raf: (cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    },
    cancelRaf: () => {
      rafQueue.length = 0;
    },
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout: (fn, ms) => {
      const timer = { fn, ms };
      timers.push(timer);
      return timer;
    },
    clearTimeout: (id) => {
      const i = timers.indexOf(id as (typeof timers)[number]);
      if (i >= 0) timers.splice(i, 1);
    },
    blurredFrame: async (_source, _state, t, blur) => {
      made.push({ t, blur });
      return {} as ImageData;
    },
    ...options,
  });
  const rec = recorderContext();
  core.attachCanvas(rec.canvas as unknown as HTMLCanvasElement);
  /** Runs the timers that are due: the settle after an edit, and the quiet wait before a blurred frame. */
  const runTimers = async () => {
    for (const timer of timers.splice(0)) timer.fn();
    await flush();
  };
  const step = async (dt: number, n = 1): Promise<void> => {
    for (let i = 0; i < n; i++) {
      clock.advance(dt);
      rafQueue.splice(0).forEach((cb) => cb());
      await flush(2);
    }
  };
  return { core, rec, made, timers, runTimers, step };
}

/** The canvas calls since `from` that add a moment at 1/N. */
const lighter = (rec: ReturnType<typeof recorderContext>, from = 0) =>
  rec.calls.slice(from).filter((c) => c.name === "set:globalCompositeOperation" && c.args[0] === "lighter").length;

describe("playing with motion blur", () => {
  it("paints each frame as three moments added at a third", async () => {
    const { core, rec, step } = setup(blurred(plain, BLUR));
    await core.seekTo(0.5);
    const from = rec.calls.length;
    await core.play();
    await step(1 / 30, 3);
    expect(lighter(rec, from)).toBeGreaterThan(0);
    const alphas = rec.calls.slice(from).filter((c) => c.name === "set:globalAlpha" && c.args[0] !== 1);
    expect(alphas.every((c) => Math.abs((c.args[0] as number) - 1 / 3) < 1e-9)).toBe(true);
    core.pause();
    await flush();
    // Paused, the canvas paints the one moment again.
    const paused = rec.calls.length;
    await core.seekTo(1);
    expect(lighter(rec, paused)).toBe(0);
    core.dispose();
  });

  it("paints one moment for a file without motion blur, or with the preview's blur off", async () => {
    for (const [state, options] of [
      [plain, {}],
      [blurred(plain, BLUR), { previewMotionBlur: false }],
    ] as const) {
      const { core, rec, step } = setup(state, options);
      await core.play();
      await step(1 / 30, 3);
      expect(lighter(rec)).toBe(0);
      core.dispose();
    }
  });
});

describe("the paused preview's blurred frame", () => {
  beforeEach(() => captureWarnings(() => undefined));
  afterEach(() => captureWarnings(null));

  async function shown() {
    const s = setup(blurred(plain, BLUR));
    const surface = fakeSurface();
    s.core.attachBlurSurface(surface as unknown as BlurSurface);
    await s.core.seekTo(0.5);
    await s.runTimers();
    return { ...s, surface };
  }

  it("is made with the file's samples once the play head has been still, and then shown", async () => {
    const { core, made, surface } = await shown();
    expect(made.at(-1)).toEqual({ t: 0.5, blur: BLUR });
    expect(surface.calls).toEqual(["hold", "show"]);
    expect(core.blurShown).toBe(true);
    core.dispose();
  });

  it("waits for a scrub to end before it is made", async () => {
    const { core, made, timers, runTimers } = setup(blurred(plain, BLUR));
    core.attachBlurSurface(fakeSurface() as unknown as BlurSurface);
    await runTimers();
    made.length = 0;
    await core.seekTo(0.2);
    await core.seekTo(0.3);
    await core.seekTo(0.4);
    // One wait, for the last position.
    expect(timers.filter((t) => t.ms === SETTLE_MS)).toHaveLength(1);
    await runTimers();
    expect(made.map((m) => m.t)).toEqual([0.4]);
    core.dispose();
  });

  it("is dropped as a seek starts", async () => {
    const { core, surface } = await shown();
    const seeking = core.seekTo(1);
    expect(core.blurShown).toBe(false);
    expect(surface.calls.at(-1)).toBe("live");
    await seeking;
    core.dispose();
  });

  it("is dropped on play", async () => {
    const { core } = await shown();
    await core.play();
    expect(core.blurShown).toBe(false);
    core.dispose();
  });

  it("is dropped on an edit, and made again once it has settled", async () => {
    const { core, made, runTimers } = await shown();
    made.length = 0;
    core.setState(blurred(plain, { shutterAngle: 360, samples: 4 }));
    expect(core.blurShown).toBe(false);
    await runTimers(); // the edit settles
    await runTimers(); // the quiet wait
    expect(made).toEqual([{ t: 0.5, blur: { shutterAngle: 360, samples: 4 } }]);
    expect(core.blurShown).toBe(true);
    core.dispose();
  });

  it("is dropped when the preview's blur is switched off", async () => {
    const { core } = await shown();
    core.previewMotionBlur = false;
    expect(core.blurShown).toBe(false);
    core.dispose();
  });

  it("is not shown when the play head moved while it was being made", async () => {
    let release!: () => void;
    const core = new PlayerCore({
      state: blurred(plain, BLUR),
      media: fakeResolver(["a"]),
      clock: new ManualClock(),
      audioOutput: new FakeAudioOutput(),
      toContextTime: (t) => t,
      frameSourceFactory: (id) => new FakeFrameSource(id),
      audioSourceFactory: (id) => new FakeAudioSource(id),
      setInterval: () => 1,
      clearInterval: () => {},
      setTimeout: (fn) => {
        fn();
        return 0;
      },
      blurredFrame: async (_s, _st, _t, _b, o) => {
        await new Promise<void>((r) => {
          release = r;
        });
        return o.going?.() === false ? null : ({} as ImageData);
      },
    });
    const later = fakeSurface();
    core.attachBlurSurface(later as unknown as BlurSurface);
    await flush();
    expect(later.mode).toBe("held");
    void core.seekTo(1);
    release();
    await flush();
    expect(later.calls).not.toContain("show");
    expect(core.blurShown).toBe(false);
    core.dispose();
  });

  it("is never made for a file without motion blur", async () => {
    const { core, made, runTimers } = setup(plain);
    const surface = fakeSurface();
    core.attachBlurSurface(surface as unknown as BlurSurface);
    await core.seekTo(0.5);
    await runTimers();
    core.pause();
    await runTimers();
    expect(made).toEqual([]);
    expect(surface.calls).toEqual([]);
    core.dispose();
  });

  it("stays sharp, with one warning, where the browser has no HTML-in-Canvas", async () => {
    const warnings: string[] = [];
    captureWarnings((m) => warnings.push(m));
    const { core, made, runTimers } = setup(blurred(plain, BLUR));
    await core.seekTo(0.5);
    await core.seekTo(0.6);
    await runTimers();
    expect(made).toEqual([]);
    expect(warnings.filter((w) => w.includes("motionBlur"))).toHaveLength(1);
    core.dispose();
  });
});

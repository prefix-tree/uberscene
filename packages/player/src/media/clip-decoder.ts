import { secondsToTicks } from "@uberscene/kit/schema";
import { type Placement, secondsSinceStart } from "@uberscene/sdk/resolver";

import {
  FRAME_WAIT_MS,
  PICK_EPS,
  QUEUE_MAX,
  QUEUE_TARGET,
  REVERSE_WINDOW_FRAMES,
  REVERSE_WINDOW_S,
  SEEK_MODE_SPEED,
} from "../constants";
import { looseProps } from "../model/props";
import { placementSourceTime, playsBackwards } from "../model/time";
import type { Frame, FrameSource } from "../types";

export type DecodeMode = "forward" | "reverse" | "seek";

/** A decoder that could not deliver a frame, naming its clip and asset; the decoder's own error is the `cause`. */
export class DecodeError extends Error {
  constructor(
    readonly id: string,
    readonly asset: string | undefined,
    cause: unknown,
  ) {
    super(`clip ${id}: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
    this.name = "DecodeError";
  }

  /** `error` from `decoder`, named once: an error that already names its clip is passed on as it is. */
  static of(decoder: ClipDecoder, error: unknown): DecodeError {
    return error instanceof DecodeError ? error : new DecodeError(decoder.id, decoder.asset, error);
  }
}

/** How far the play head may run past the newest queued frame before the stream is restarted from the head. */
const BEHIND_RESEEK_S = 1.0;

/**
 * Decoded frames for one placement. Forward playback streams from the source
 * into a short queue; reverse pre-decodes windows behind the cursor; seek
 * mode (high speeds, scrubbing) fetches single frames. Freezes hold one
 * retained frame. The decoder never blocks a playing tick: when the frame for
 * `t` is not ready it returns the last frame it delivered.
 */
export class ClipDecoder {
  readonly id: string;
  readonly sourceKey: string;
  private queue: Frame[] = [];
  private current: Frame | null = null;
  private generation = 0;
  private gen: AsyncGenerator<Frame, void, unknown> | null = null;
  private pumping: Promise<void> | null = null;
  private streamEnd = 0;
  private seekPending: Promise<void> | null = null;
  /** The source time `seekPending` fetches. */
  private seekPendingAt = 0;
  private reverseLow = Number.POSITIVE_INFINITY;
  private reverseLoading: Promise<void> | null = null;
  private readonly freezes = new Map<string, Promise<Frame | null>>();
  private disposed = false;
  private primed: Promise<void> | null = null;
  /** The prime still fetching its first frame, and the source time it is for; one is never cancelled for a near time. */
  private priming: { st: number; generation: number; run: Promise<void> } | null = null;
  /** The mode the last frame was asked in; a change drops what the old mode read ahead and starts afresh. */
  private lastMode: DecodeMode | null = null;
  private restart = false;

  private _placement: Placement;
  private _children: readonly Placement[];

  /** The asset it decodes: the placement's own, or another of the same frames read at the same times (a matte). */
  readonly asset: string | undefined;

  constructor(
    private readonly source: FrameSource,
    placement: Placement,
    children: readonly Placement[],
    /** The play rate: the clip's own speed is read from its placement, so an edit to it takes effect at once. */
    private readonly rate: () => number,
    asset?: string,
  ) {
    this.id = placement.id;
    this.asset = asset ?? placement.source?.asset;
    this.sourceKey = sourceKeyOf(placement, asset);
    this._placement = placement;
    this._children = children;
  }

  /** Asset and direction: everything else (trim, speed, freezes) may change under a live decoder. */
  static sourceKey(p: Placement, asset?: string): string {
    return sourceKeyOf(p, asset);
  }

  get placement(): Placement {
    return this._placement;
  }
  get children(): readonly Placement[] {
    return this._children;
  }

  /**
   * Take a new resolve of the same placement. A trim or speed change moves
   * where source time lands; the queue is kept and the next `frameFor` reseeks
   * only if the new source time falls outside what is queued.
   */
  update(placement: Placement, children: readonly Placement[]): void {
    this._placement = placement;
    this._children = children;
    // A freeze moved to another `at`, or removed: its held frame is not shown again, so it goes.
    const used = new Set(children.filter((c) => c.kind === "freeze").map(freezeKey));
    for (const [key, held] of this.freezes)
      if (!used.has(key)) {
        this.freezes.delete(key);
        void held.then((f) => f?.close());
      }
  }

  get mode(): DecodeMode {
    if (playsBackwards(this.placement)) return "reverse";
    const speed = (this.placement.source?.speed ?? 1) * this.rate();
    return Math.abs(speed) > SEEK_MODE_SPEED ? "seek" : "forward";
  }

  get queued(): number {
    return this.queue.length;
  }
  get ready(): Promise<void> {
    return this.primed ?? Promise.resolve();
  }

  sourceTime(t: number): number {
    return placementSourceTime(this.placement, this.children, t);
  }

  /** Jump to composition time `t`: cancel streaming, fetch the frame, restart from there. */
  prime(t: number): Promise<void> {
    this.cancelStream();
    this.restart = false;
    this.lastMode = this.mode;
    const st = this.sourceTime(t);
    const run = async (): Promise<void> => {
      const gen = this.generation;
      const frame = await this.source.frameAt(st);
      if (gen !== this.generation || this.disposed) {
        frame?.close();
        return;
      }
      this.setCurrent(frame);
      if (this.mode === "forward") this.startStream(st);
      else if (this.mode === "reverse") {
        this.reverseLow = st;
      }
    };
    return this.setPrimed(run());
  }

  /**
   * The frame to draw at composition time `t`. With `wait`, fetch it if it is
   * not queued, for at most `FRAME_WAIT_MS`; with `exact` as well, for as long
   * as it takes, so an export never draws a frame it did not wait for.
   */
  async frameFor(t: number, wait: boolean, exact = false): Promise<Frame | null> {
    if (this.disposed) return null;
    const freeze = this.activeFreeze(t);
    if (freeze) return this.freezeFrame(freeze, wait);
    const st = this.sourceTime(t);
    const mode = this.mode;
    if (mode !== this.lastMode) {
      // A speed or rate edit that crosses the seek threshold: a forward stream left idle (or ended) would otherwise
      // hold its last frame until the head ran far enough past it to reseek.
      if (this.lastMode !== null) {
        this.cancelStream();
        this.restart = true;
      }
      this.lastMode = mode;
    }
    if (mode === "seek") return this.seekFrame(st, wait);
    if (mode === "reverse") return this.reverseFrame(st, wait);
    return this.forwardFrame(st, wait, exact);
  }

  /** Close consumed frames; called after a frame was painted. */
  advance(t: number): void {
    if (this.mode !== "forward") return;
    const st = this.sourceTime(t);
    while (
      this.queue.length > 0 &&
      this.queue[0]!.timestamp + this.queue[0]!.duration <= st &&
      this.queue.length > 1 &&
      this.queue[1]!.timestamp <= st + PICK_EPS
    ) {
      this.queue.shift()!.close();
    }
    this.pump();
  }

  dispose(): void {
    this.disposed = true;
    this.cancelStream();
    this.setCurrent(null);
    for (const p of this.freezes.values()) void p.then((f) => f?.close());
    this.freezes.clear();
  }

  private async forwardFrame(st: number, wait: boolean, exact = false): Promise<Frame | null> {
    const newest = this.queue[this.queue.length - 1] ?? this.current;
    const behind = newest !== null && st - (newest.timestamp + newest.duration) > BEHIND_RESEEK_S;
    const before =
      this.current !== null &&
      st + PICK_EPS < this.current.timestamp &&
      !this.queue.some((f) => f.timestamp <= st + PICK_EPS);
    if (this.restart || (this.gen === null && this.queue.length === 0 && this.current === null)) {
      const run = this.primeNear(st);
      if (wait) {
        await run;
        return this.current;
      }
      return null;
    }
    if (behind || before) {
      const run = this.primeNear(st);
      if (wait) {
        await run;
        return this.current;
      }
      return this.current;
    }
    if (!wait) {
      const picked = this.forwardPick(st);
      this.pump();
      return picked ?? this.current;
    }
    const deadline = exact ? Number.POSITIVE_INFINITY : Date.now() + FRAME_WAIT_MS;
    for (;;) {
      const picked = this.forwardPick(st);
      const next = this.queue[0];
      // A frame that starts within PICK_EPS after `st` is the one to pick, so the picked frame is final only if
      // it lasts past that tolerance too; otherwise the next frame may simply not be decoded yet.
      const settled =
        (next !== undefined && next.timestamp > st + PICK_EPS) ||
        this.gen === null ||
        (picked !== null && picked.timestamp + picked.duration > st + PICK_EPS);
      if (settled || Date.now() >= deadline || this.disposed) {
        this.pump();
        return picked ?? this.current;
      }
      await this.pumpOnce();
    }
  }

  /** The newest queued frame at or before `st` becomes current; older ones are consumed. */
  private forwardPick(st: number): Frame | null {
    let best: Frame | null = null;
    let index = -1;
    for (let i = 0; i < this.queue.length; i++) {
      if (this.queue[i]!.timestamp <= st + PICK_EPS) {
        best = this.queue[i]!;
        index = i;
      } else break;
    }
    if (!best) return null;
    for (let i = 0; i < index; i++) this.queue[i]!.close();
    this.queue.splice(0, index + 1);
    this.setCurrent(best);
    return best;
  }

  /**
   * A prime at `st`, or the one still fetching for a time within `BEHIND_RESEEK_S` of it. Restarting it on every tick
   * as playback runs on would cancel each seek before it lands whenever one seek takes longer than a frame.
   */
  private primeNear(st: number): Promise<void> {
    const pending = this.priming;
    if (pending && pending.generation === this.generation && Math.abs(st - pending.st) <= BEHIND_RESEEK_S)
      return pending.run;
    return this.primeAtSource(st);
  }

  private primeAtSource(st: number): Promise<void> {
    this.cancelStream();
    this.restart = false;
    const gen = this.generation;
    const run = this.setPrimed(
      this.source.frameAt(st).then((frame) => {
        if (gen !== this.generation || this.disposed) {
          frame?.close();
          return;
        }
        this.setCurrent(frame);
        this.startStream(st);
      }),
    );
    const priming = { st, generation: gen, run };
    this.priming = priming;
    const settle = () => {
      if (this.priming === priming) this.priming = null;
    };
    run.then(settle, settle);
    return run;
  }

  /**
   * The first frame's fetch becomes `ready`. A failure names this clip; it is marked handled here, because the
   * decoder is often primed by callers that do not wait (mounting, a tick that does not wait), and reaches whoever
   * awaits `ready` or the returned promise.
   */
  private setPrimed(run: Promise<void>): Promise<void> {
    const primed = run.catch((error: unknown) => {
      throw DecodeError.of(this, error);
    });
    primed.catch(() => undefined);
    this.primed = primed;
    return primed;
  }

  private startStream(from: number): void {
    // Stream to the asset's end, not the clip's out point: the queue bounds the work and a later
    // trim that extends the clip then needs no restart.
    this.streamEnd = Number.POSITIVE_INFINITY;
    this.gen = this.source.stream(from, this.streamEnd);
    this.pump();
  }

  private pump(): void {
    if (this.pumping || this.gen === null || this.queue.length >= QUEUE_TARGET || this.disposed) return;
    void this.pumpOnce();
  }

  /** Pull frames until the queue is at target; a caller that finds a pump running awaits that one. */
  private pumpOnce(): Promise<void> {
    if (this.pumping) return this.pumping;
    if (this.gen === null) return Promise.resolve();
    const gen = this.gen,
      generation = this.generation;
    const run = async (): Promise<void> => {
      try {
        while (this.queue.length < QUEUE_TARGET && this.gen === gen) {
          let next: IteratorResult<Frame>;
          try {
            next = await gen.next();
          } catch (error) {
            // Disposing the decoder (or seeking past this stream) closes its input under a pending read; that read's
            // error is the expected end of the stream, not a failure.
            if (generation !== this.generation || this.disposed) return;
            throw error;
          }
          if (generation !== this.generation || this.disposed) {
            if (!next.done) next.value.close();
            return;
          }
          if (next.done) {
            this.gen = null;
            return;
          }
          const frame = next.value;
          const last = this.queue[this.queue.length - 1];
          if (last && frame.timestamp <= last.timestamp) {
            frame.close();
            continue;
          }
          this.queue.push(frame);
          while (this.queue.length > QUEUE_MAX) this.queue.shift()!.close();
        }
      } finally {
        this.pumping = null;
      }
    };
    this.pumping = run();
    return this.pumping;
  }

  private seekFrame(st: number, wait: boolean): Promise<Frame | null> {
    if (
      this.current &&
      this.current.timestamp <= st + PICK_EPS &&
      st + PICK_EPS < this.current.timestamp + this.current.duration
    )
      return Promise.resolve(this.current);
    if (this.seekPending) {
      // A wait for another time than the seek in flight: that seek's frame is not this one, and a paused preview
      // would keep it, as nothing asks again. Ask once more when it lands.
      if (wait && this.seekPendingAt !== st) return this.seekPending.then(() => this.seekFrame(st, true));
    } else {
      const gen = this.generation;
      this.seekPendingAt = st;
      this.seekPending = this.source.frameAt(st).then((frame) => {
        this.seekPending = null;
        if (gen !== this.generation || this.disposed) {
          frame?.close();
          return;
        }
        this.setCurrent(frame);
      });
    }
    return wait ? this.seekPending.then(() => this.current) : Promise.resolve(this.current);
  }

  private async reverseFrame(st: number, wait: boolean): Promise<Frame | null> {
    const pick = (): Frame | null => {
      let best: Frame | null = null;
      let index = -1;
      for (let i = 0; i < this.queue.length; i++) {
        // The same slack as forward: a container's ms-rounded stamp (0.067 for 0.0667) would otherwise lose its turn,
        // and the frame before it would show twice.
        if (this.queue[i]!.timestamp <= st + PICK_EPS) {
          best = this.queue[i]!;
          index = i;
        }
      }
      if (!best) return null;
      for (let i = index + 1; i < this.queue.length; i++) {
        const f = this.queue[i]!;
        if (f === this.current) this.current = null;
        f.close();
      }
      this.queue.length = index + 1;
      this.setCurrent(best);
      return best;
    };
    const have = pick();
    const needEarlier = this.queue.length === 0 || this.queue[0]!.timestamp > st - 1e-6 || st < this.reverseLow;
    const src = this.placement.source;
    const low = Math.min(this.reverseLow, this.queue[0]?.timestamp ?? Number.POSITIVE_INFINITY);
    if (needEarlier && src && low > src.in && !this.reverseLoading) {
      this.reverseLoading = this.loadReverseWindow(Math.min(low, st + 1e-6), src.in);
    }
    if (have && (!needEarlier || !wait)) return have;
    if (wait && this.reverseLoading) {
      await this.reverseLoading;
      return pick() ?? this.current;
    }
    return have ?? this.current;
  }

  private async loadReverseWindow(to: number, floor: number): Promise<void> {
    const gen = this.generation;
    const from = Math.max(floor, to - REVERSE_WINDOW_S);
    const frames: Frame[] = [];
    try {
      for await (const f of this.source.stream(from, to)) {
        if (gen !== this.generation || this.disposed) {
          f.close();
          return;
        }
        if (f.timestamp >= to) {
          f.close();
          break;
        }
        frames.push(f);
        if (frames.length > REVERSE_WINDOW_FRAMES) frames.shift()!.close();
      }
      if (gen !== this.generation || this.disposed) {
        frames.forEach((f) => f.close());
        return;
      }
      this.queue = [...frames, ...this.queue];
      // Only the newest REVERSE_WINDOW_FRAMES of the window are kept, so what is covered starts at the oldest kept
      // frame, not at `from`; the next load then fetches the frames below it. Every kept frame is older than `to`
      // (at most the old low), so the low only falls; an empty window falls back to `from`, which is below `to` or is
      // the floor, where loading stops.
      this.reverseLow = frames[0]?.timestamp ?? from;
    } finally {
      this.reverseLoading = null;
    }
  }

  private activeFreeze(t: number): Placement | null {
    // In ticks: a freeze from 0.1 s for 0.2 s ends at 0.30000000000000004 as doubles, a frame after frame 9 starts.
    const rel = secondsToTicks(secondsSinceStart(this.placement, t));
    for (const c of this.children) {
      if (c.kind !== "freeze") continue;
      const fs = secondsToTicks(Number(c.props.start ?? 0)),
        fd = secondsToTicks(Number(c.props.duration ?? 0));
      if (rel >= fs && rel < fs + fd) return c;
    }
    return null;
  }

  private freezeFrame(freeze: Placement, wait: boolean): Promise<Frame | null> {
    const key = freezeKey(freeze);
    let p = this.freezes.get(key);
    if (!p) {
      p = this.source.frameAt(Number(looseProps(freeze).at ?? 0)).then((f) => {
        if (!f) return null;
        const held = f.retain();
        if (held !== f) f.close();
        return held;
      });
      this.freezes.set(key, p);
    }
    return wait ? p : Promise.race([p, Promise.resolve(this.current)]);
  }

  private setCurrent(frame: Frame | null): void {
    if (this.current && this.current !== frame && !this.queue.includes(this.current)) this.current.close();
    this.current = frame;
  }

  private cancelStream(): void {
    this.generation++;
    const gen = this.gen;
    this.gen = null;
    if (gen) void gen.return(undefined).catch(() => undefined);
    for (const f of this.queue) if (f !== this.current) f.close();
    this.queue = [];
    this.reverseLow = Number.POSITIVE_INFINITY;
  }
}

/** A held frame by freeze and the source time it holds: a freeze moved to another `at` holds another frame. */
function freezeKey(freeze: Placement): string {
  return `${freeze.id}|${Number(looseProps(freeze).at ?? 0)}`;
}

function sourceKeyOf(p: Placement, asset?: string): string {
  const s = p.source;
  return s ? `${asset ?? s.asset}|${playsBackwards(p) ? "r" : "f"}` : p.id;
}

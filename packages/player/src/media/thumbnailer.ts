import { ALL_FORMATS, AudioBufferSink, BlobSource, CanvasSink, Input, UrlSource } from "mediabunny";

import { secondsToTicks, TICKS_PER_SECOND, ticksToSeconds } from "@uberscene/kit/schema";
import type { WaveformSummary } from "@uberscene/sdk/resolver";

import { PICK_EPS } from "../constants";
import type { MediaHandle, MediaResolver } from "../types";
import { toResolver } from "./resolver";

/** A small picture of one moment of an asset, as a timeline strip draws it. */
export interface Thumbnail {
  /** What to pass to `drawImage`. */
  readonly image: CanvasImageSource;
  readonly width: number;
  readonly height: number;
}

/** One picture a strip wants: of `asset` at `time`, a source second `snap` gave. */
export interface ThumbnailRequest {
  readonly asset: string;
  /** `image` has one picture whatever the time. */
  readonly kind: "video" | "image";
  readonly time: number;
}

/** How tall a thumbnailer makes its pictures and how many it keeps. */
export interface ThumbnailerOptions {
  /** Pixels tall each picture is decoded at. Default 48. */
  readonly height?: number;
  /** Pictures kept per asset; the one drawn longest ago goes first past this. Default 400. */
  readonly perAsset?: number;
}

/** Pictures and sound levels of media for a timeline, decoded in the background and kept. */
export interface Thumbnailer {
  /** Pixels tall each picture is. */
  readonly height: number;
  /**
   * The source second a picture for `time` is taken at, on a grid of about `step` seconds (a power of two of 1/64 s),
   * so that scrolling and small trims ask for pictures already made, and a picture made at one zoom is found at the
   * next. A `step` of 0 keeps `time` as it is (a clip's first frame, shown exactly).
   */
  snap(time: number, step: number): number;
  /** The picture of `asset` at `time` (from `snap`), if it is made. */
  get(asset: string, time: number): Thumbnail | undefined;
  /**
   * What `owner` (a timeline row) shows now. It replaces what that owner asked for before; a picture no owner wants
   * any more is not decoded.
   */
  want(owner: string, requests: readonly ThumbnailRequest[]): void;
  /** Called after each picture or sound level that lands. Returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
  /**
   * The sound level of an asset per 10 ms, decoded once and kept: for media whose manifest entry has no `waveform`.
   * Null when it has no sound or it cannot be decoded.
   */
  waveform(asset: string): Promise<WaveformSummary | null>;
  /** How many pictures were decoded so far and how many are kept now. */
  stats(): { readonly decoded: number; readonly kept: number };
  dispose(): void;
}

/** Decodes the pictures of one asset; what `createThumbnailer` builds on, swapped for a fake in tests. */
export interface PicturePicker {
  /** The pictures at `times`, ascending, in order: null where there is none. The caller may stop early. */
  at(times: readonly number[]): AsyncIterable<Thumbnail | null>;
  close(): void;
}

/** How pictures and sound levels are decoded, by default with mediabunny. */
export interface ThumbnailBackend {
  pictures(handle: MediaHandle, kind: "video" | "image", height: number): Promise<PicturePicker>;
  waveform(handle: MediaHandle): Promise<WaveformSummary | null>;
}

const BASE_TICKS = TICKS_PER_SECOND / 64;
const MAX_POWER = 14;
/** Pictures decoded in one pass before the queue is read again, so a scroll drops what left the view soon. */
const BATCH = 6;
/** Seconds of sound in each waveform bin, as `uberscene add` measures it. */
const BIN_SECONDS = 0.01;

/** Ticks of the grid cell `time` falls nearest to, for a picture every `step` seconds. */
export function gridTicks(time: number, step: number): number {
  const ticks = secondsToTicks(Math.max(0, time));
  if (!(step > 0)) return ticks;
  const power = Math.min(MAX_POWER, Math.max(0, Math.ceil(Math.log2(secondsToTicks(step) / BASE_TICKS))));
  const cell = BASE_TICKS * 2 ** power;
  return Math.round(ticks / cell) * cell;
}

class Lru {
  private readonly items = new Map<number, Thumbnail>();
  constructor(private readonly max: number) {}
  get(key: number): Thumbnail | undefined {
    const t = this.items.get(key);
    if (t) {
      this.items.delete(key);
      this.items.set(key, t);
    }
    return t;
  }
  has(key: number): boolean {
    return this.items.has(key);
  }
  set(key: number, t: Thumbnail): void {
    this.items.delete(key);
    this.items.set(key, t);
    for (const old of this.items.keys()) {
      if (this.items.size <= this.max) break;
      this.items.delete(old);
    }
  }
  get size(): number {
    return this.items.size;
  }
}

interface AssetState {
  readonly kind: "video" | "image";
  readonly cache: Lru;
  picker?: Promise<PicturePicker | null>;
  running: boolean;
}

/**
 * A thumbnailer over `media` (the player's `media` option, or `{ resolve: (id) => core.resolveMedia(id) }`). Pictures
 * come from mediabunny's `CanvasSink` at `height` pixels, kept per asset, decoded in time order a few at a time.
 */
export function createThumbnailer(
  media: MediaResolver | Readonly<Record<string, Blob | string>>,
  options: ThumbnailerOptions = {},
  backend: ThumbnailBackend = mediabunnyBackend,
): Thumbnailer {
  const resolver = toResolver(media);
  const height = options.height ?? 48;
  const perAsset = options.perAsset ?? 400;
  const assets = new Map<string, AssetState>();
  const owners = new Map<string, readonly ThumbnailRequest[]>();
  const listeners = new Set<() => void>();
  const waves = new Map<string, Promise<WaveformSummary | null>>();
  let decoded = 0;
  let disposed = false;

  const notify = () => {
    for (const l of listeners) l();
  };

  const stateOf = (asset: string, kind: "video" | "image"): AssetState => {
    let s = assets.get(asset);
    if (!s) assets.set(asset, (s = { kind, cache: new Lru(perAsset), running: false }));
    return s;
  };

  const keyOf = (kind: "video" | "image", time: number) => (kind === "image" ? 0 : secondsToTicks(time));

  /** The keys of `asset` some owner wants and nothing has made yet, ascending. */
  const missing = (asset: string, s: AssetState): number[] => {
    const keys = new Set<number>();
    for (const list of owners.values())
      for (const r of list)
        if (r.asset === asset && !s.cache.has(keyOf(s.kind, r.time))) keys.add(keyOf(s.kind, r.time));
    return [...keys].sort((a, b) => a - b);
  };

  const run = async (asset: string, s: AssetState) => {
    if (s.running) return;
    s.running = true;
    try {
      s.picker ??= resolver
        .resolve(asset)
        .then((handle) => backend.pictures(handle, s.kind, height))
        .catch(() => null);
      const picker = await s.picker;
      if (!picker) return;
      for (let keys = missing(asset, s); keys.length > 0 && !disposed; keys = missing(asset, s)) {
        const batch = keys.slice(0, BATCH);
        let i = 0;
        let landed = false;
        for await (const picture of picker.at(batch.map(ticksToSeconds))) {
          const key = batch[i++] as number;
          if (disposed) return;
          // Kept even when null, as an empty picture, so a time past the end is not asked again.
          s.cache.set(key, picture ?? { image: emptyImage, width: 0, height: 0 });
          if (picture) decoded++;
          landed = true;
          notify();
          if (i >= batch.length) break;
        }
        if (!landed) break;
      }
    } finally {
      s.running = false;
    }
  };

  return {
    height,
    snap: (time, step) => ticksToSeconds(gridTicks(time, step)),
    get(asset, time) {
      const s = assets.get(asset);
      const t = s?.cache.get(keyOf(s.kind, time));
      return t && t.width > 0 ? t : undefined;
    },
    want(owner, requests) {
      if (disposed) return;
      if (requests.length === 0) owners.delete(owner);
      else owners.set(owner, requests);
      for (const r of requests) void run(r.asset, stateOf(r.asset, r.kind));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    waveform(asset) {
      let w = waves.get(asset);
      if (!w) {
        w = resolver
          .resolve(asset)
          .then((handle) => backend.waveform(handle))
          .catch(() => null);
        w.then((summary) => summary && !disposed && notify());
        waves.set(asset, w);
      }
      return w;
    },
    stats: () => ({ decoded, kept: [...assets.values()].reduce((n, s) => n + s.cache.size, 0) }),
    dispose() {
      disposed = true;
      owners.clear();
      listeners.clear();
      for (const s of assets.values()) void s.picker?.then((p) => p?.close());
      assets.clear();
    },
  };
}

/** What an asset with no picture at a time keeps in its place. */
const emptyImage = {} as CanvasImageSource;

function inputOf(handle: MediaHandle): Input {
  if (handle.kind === "path") throw new Error(`a browser cannot read the path ${handle.path}; give it a URL`);
  const source = handle.kind === "blob" ? new BlobSource(handle.blob) : new UrlSource(handle.url);
  return new Input({ source, formats: ALL_FORMATS });
}

const mediabunnyBackend: ThumbnailBackend = {
  async pictures(handle, kind, height) {
    if (kind === "image") {
      if (handle.kind === "path") throw new Error(`a browser cannot read the path ${handle.path}; give it a URL`);
      const blob = handle.kind === "blob" ? handle.blob : await (await fetch(handle.url)).blob();
      const bitmap = await createImageBitmap(blob, { resizeHeight: height, resizeQuality: "medium" });
      const picture: Thumbnail = { image: bitmap, width: bitmap.width, height: bitmap.height };
      return {
        async *at(times) {
          for (let i = 0; i < times.length; i++) yield picture;
        },
        close: () => bitmap.close(),
      };
    }
    const input = inputOf(handle);
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) {
      input.dispose();
      throw new Error("no video track this browser decodes");
    }
    // No pool: each picture is a canvas of its own, kept in the cache.
    const sink = new CanvasSink(track, { height, fit: "contain" });
    return {
      async *at(times) {
        for await (const wrapped of sink.canvasesAtTimestamps(times.map((t) => t + PICK_EPS))) {
          yield wrapped ? { image: wrapped.canvas, width: wrapped.canvas.width, height: wrapped.canvas.height } : null;
        }
      },
      close: () => input.dispose(),
    };
  },

  async waveform(handle) {
    const input = inputOf(handle);
    try {
      const track = await input.getPrimaryAudioTrack();
      if (!track || !(await track.canDecode())) return null;
      const sampleRate = await track.getSampleRate();
      const perBin = Math.max(1, Math.round(sampleRate * BIN_SECONDS));
      const peaks: number[] = [];
      const rms: number[] = [];
      let peak = 0;
      let sum = 0;
      let n = 0;
      const close = () => {
        peaks.push(Math.min(1, peak));
        rms.push(Math.min(1, Math.sqrt(sum / Math.max(1, n))));
        peak = sum = n = 0;
      };
      // Streamed a buffer at a time, mixed to one channel: a long file never sits in memory whole.
      for await (const { buffer } of new AudioBufferSink(track).buffers()) {
        const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
        for (let i = 0; i < buffer.length; i++) {
          let v = 0;
          for (const data of channels) v += data[i] ?? 0;
          v /= channels.length || 1;
          const a = Math.abs(v);
          if (a > peak) peak = a;
          sum += v * v;
          if (++n === perBin) close();
        }
      }
      if (n > 0) close();
      return { binSeconds: perBin / sampleRate, peaks, rms };
    } finally {
      input.dispose();
    }
  },
};

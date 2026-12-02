import { capabilitiesOf } from "@uberscene/kit/schema";
import { placementSourceTime } from "@uberscene/player/engine";
import { assetIdOf, lookupAsset, type Placement, type ResolvedState, type WaveformSummary } from "@uberscene/sdk";

/** What a bar draws behind its label: a filmstrip of its picture, the level of its sound, or both. */
export interface BarMedia {
  readonly asset: string;
  /** Its picture, for a filmstrip: a video's frames or an image's one picture. Absent for a sound. */
  readonly picture?: "video" | "image";
  /** Width over height of the asset's picture; 16:9 when the manifest does not say. */
  readonly aspect: number;
  /** Whether it sounds and its asset has sound: a waveform under the label. */
  readonly sound: boolean;
  /** The level `uberscene add` measured, when the manifest has it. */
  readonly waveform?: WaveformSummary;
  /** Source seconds per timeline second (its `speed`), for how far apart the strip's pictures are. */
  readonly speed: number;
  /** The second of the source shown at timeline second `t`, as the player maps it: trims, speed, ramps, reverse, freezes. */
  readonly sourceAt: (t: number) => number;
}

/** What the bar of element `id` draws behind it, or undefined when it plays no media file. */
export function barMediaOf(state: ResolvedState, id: string): BarMedia | undefined {
  const p = state.items.get(id);
  const source = p?.source;
  if (!p || !source) return undefined;
  const entry = lookupAsset(state.manifest, source.asset);
  if (!entry) return undefined;
  const can = capabilitiesOf(p.kind);
  const picture =
    can.visual && (entry.kind === "video" || entry.kind === "image") ? (entry.kind as "video" | "image") : undefined;
  // A video sounds when the manifest says it has an audio stream or a measured level: a silent one decodes nothing.
  const sound =
    can.audio &&
    (entry.kind === "audio" || (entry.kind === "video" && (entry.audio !== undefined || entry.waveform !== undefined)));
  if (!picture && !sound) return undefined;
  const children = p.children.map((c) => state.items.get(c)).filter((c): c is Placement => c !== undefined);
  return {
    asset: assetIdOf(source.asset),
    ...(picture ? { picture } : {}),
    aspect: entry.width && entry.height ? entry.width / entry.height : 16 / 9,
    sound,
    ...(entry.waveform && entry.waveform.peaks.length > 0 ? { waveform: entry.waveform } : {}),
    speed: Math.abs(source.speed) || 1,
    sourceAt: (t) => placementSourceTime(p, children, t),
  };
}

/** The source second under pixel `x` of a bar that starts at timeline second `start`, at `zoom` pixels a second. */
export const sourceAtPixel = (media: Pick<BarMedia, "sourceAt">, start: number, zoom: number, x: number): number =>
  media.sourceAt(start + x / zoom);

/** One picture of a filmstrip: where it is drawn on the bar and the source second it shows. */
export interface StripColumn {
  /** Pixels from the bar's left edge. */
  readonly x: number;
  /** A source second from `snap`. */
  readonly time: number;
}

export interface StripInput {
  /** Timeline second of the bar's left edge, as drawn. */
  readonly start: number;
  /** Bar width in pixels. */
  readonly width: number;
  readonly zoom: number;
  /** Width of one picture in pixels. */
  readonly thumb: number;
  /** The pixels of the bar to cover, from its left edge: what is in view. */
  readonly from: number;
  readonly to: number;
  readonly media: Pick<BarMedia, "sourceAt" | "speed">;
  /** The thumbnailer's grid: a source second for `time`, about every `step` seconds; 0 keeps it exact. */
  readonly snap: (time: number, step: number) => number;
}

/**
 * The pictures of a bar's filmstrip in view: one every `thumb` pixels from the bar's left edge, each the frame the
 * bar plays at that pixel. The first is the clip's first frame exactly; the rest sit on the thumbnailer's grid, so a
 * scroll or a small trim reuses pictures already made.
 */
export function stripColumns({ start, width, zoom, thumb, from, to, media, snap }: StripInput): StripColumn[] {
  if (!(thumb > 0) || !(zoom > 0)) return [];
  const first = Math.max(0, Math.floor(Math.max(0, from) / thumb));
  const last = Math.ceil(Math.min(width, to) / thumb);
  const step = (thumb / zoom) * media.speed;
  const out: StripColumn[] = [];
  for (let k = first; k < last; k++) {
    const x = k * thumb;
    out.push({ x, time: snap(sourceAtPixel(media, start, zoom, x), k === 0 ? 0 : step) });
  }
  return out;
}

/** A waveform's level per pixel column: its peak and RMS, 0 to 1. */
export interface WaveColumns {
  readonly peaks: Float32Array;
  readonly rms: Float32Array;
}

/**
 * The level under each pixel of a bar from `from` to `to` (pixels from its left edge), read from a waveform summary:
 * each column the loudest bin of the source stretch it plays, and that stretch's loudest RMS.
 */
export function waveColumns(
  wave: WaveformSummary,
  media: Pick<BarMedia, "sourceAt">,
  start: number,
  zoom: number,
  from: number,
  to: number,
): WaveColumns {
  const n = Math.max(0, Math.ceil(to) - Math.floor(from));
  const peaks = new Float32Array(n);
  const rms = new Float32Array(n);
  const x0 = Math.floor(from);
  let a = sourceAtPixel(media, start, zoom, x0);
  for (let i = 0; i < n; i++) {
    const b = sourceAtPixel(media, start, zoom, x0 + i + 1);
    const lo = Math.min(a, b) / wave.binSeconds;
    const hi = Math.max(a, b) / wave.binSeconds;
    const firstBin = Math.max(0, Math.floor(lo));
    const lastBin = Math.min(wave.peaks.length - 1, Math.max(firstBin, Math.ceil(hi) - 1));
    let peak = 0;
    let level = 0;
    for (let k = firstBin; k <= lastBin; k++) {
      peak = Math.max(peak, wave.peaks[k] ?? 0);
      level = Math.max(level, wave.rms[k] ?? 0);
    }
    peaks[i] = Math.min(1, peak);
    rms[i] = Math.min(1, level);
    a = b;
  }
  return { peaks, rms };
}

/**
 * A waveform as pixels, `columns` wide and `height` tall, RGBA: each column's RMS drawn solid and its peak fainter,
 * mirrored about the middle, on a square-root scale as an editor shows a level, so a quiet sound still reads. One
 * picture to put on the canvas, not a rectangle per column.
 */
export function wavePixels(
  { peaks, rms }: WaveColumns,
  height: number,
  [r, g, b]: readonly [number, number, number],
): Uint8ClampedArray<ArrayBuffer> {
  const width = peaks.length;
  const out = new Uint8ClampedArray(width * height * 4);
  const mid = height / 2;
  for (let x = 0; x < width; x++) {
    const outer = Math.max(0.5, (Math.sqrt(peaks[x] ?? 0) * height) / 2);
    const inner = Math.max(0.5, (Math.sqrt(rms[x] ?? 0) * height) / 2);
    const top = Math.max(0, Math.floor(mid - outer));
    const bottom = Math.min(height, Math.ceil(mid + outer));
    for (let y = top; y < bottom; y++) {
      const i = (y * width + x) * 4;
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
      out[i + 3] = Math.abs(y + 0.5 - mid) <= inner ? 230 : 115;
    }
  }
  return out;
}

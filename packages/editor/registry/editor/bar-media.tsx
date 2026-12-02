import { useEffect, useLayoutEffect, useRef } from "react";

import type { Thumbnail, Thumbnailer, ThumbnailRequest } from "@uberscene/player";
import type { WaveformSummary } from "@uberscene/sdk";

import { type BarMedia as Media, stripColumns, waveColumns, wavePixels } from "./bar-media-math";

/** A bar as the row draws it: where it is now (or where a drag puts it) and what it plays. */
export interface MediaBar {
  readonly id: string;
  /** Timeline seconds, as drawn. */
  readonly start: number;
  readonly duration: number;
  /** Seconds a drag in progress has moved it by: its pictures move with it. */
  readonly shift: number;
  readonly media: Media;
}

interface Props {
  /** The track: what the thumbnailer knows this row's requests by. */
  readonly owner: string;
  readonly bars: readonly MediaBar[];
  readonly zoom: number;
  /** The row's height in pixels. */
  readonly height: number;
  readonly thumbnailer: Thumbnailer;
}

/** The bars' inset from the row's top and bottom (`inset-y-1.5`) and their corner radius (`rounded-md`). */
const INSET = 6;
const RADIUS = 6;

/**
 * One canvas behind a track row's bars: a filmstrip of each video or image bar, and the waveform of each one that
 * sounds. It covers only the part of the row in view, and draws again on scroll, zoom, trim and as pictures land.
 */
export function BarMedia({ owner, bars, zoom, height, thumbnailer }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const props = useRef({ bars, zoom, height, thumbnailer, owner });
  props.current = { bars, zoom, height, thumbnailer, owner };
  const frame = useRef(0);
  const waves = useRef(new Map<string, WaveformSummary | null>());
  const schedule = useRef(() => {});

  useEffect(() => {
    const el = canvas.current;
    const row = el?.parentElement;
    if (!el || !row) return;
    const viewport = el.closest<HTMLElement>("[data-slot=scroll-area-viewport]") ?? row.parentElement ?? row;
    const draw = () => {
      frame.current = 0;
      paint(el, row, viewport, props.current, waves.current);
    };
    schedule.current = () => {
      if (!frame.current) frame.current = requestAnimationFrame(draw);
    };
    const go = () => schedule.current();
    viewport.addEventListener("scroll", go, { passive: true });
    const resize = new ResizeObserver(go);
    resize.observe(viewport);
    const unsubscribe = thumbnailer.subscribe(go);
    go();
    return () => {
      viewport.removeEventListener("scroll", go);
      resize.disconnect();
      unsubscribe();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      thumbnailer.want(owner, []);
    };
  }, [thumbnailer, owner]);

  // Every render (a zoom, a trim, a drag step) draws again, on the next frame.
  useLayoutEffect(() => schedule.current());

  return (
    <canvas
      ref={canvas}
      aria-hidden
      data-editor-bar-media={owner}
      className="pointer-events-none absolute top-0 left-0 text-muted-foreground will-change-transform"
    />
  );
}

function paint(
  el: HTMLCanvasElement,
  row: HTMLElement,
  viewport: HTMLElement,
  { bars, zoom, height, thumbnailer, owner }: Props,
  waves: Map<string, WaveformSummary | null>,
) {
  const rowBox = row.getBoundingClientRect();
  const view = viewport.getBoundingClientRect();
  const from = Math.max(0, Math.floor(view.left - rowBox.left));
  const to = Math.max(from, Math.min(rowBox.width, Math.ceil(view.right - rowBox.left)));
  const width = to - from;
  const dpr = window.devicePixelRatio || 1;
  // Moved and redrawn on a layer of its own: a scroll repaints this canvas, not the row and the bars over it.
  el.style.transform = `translateX(${from}px)`;
  el.style.width = `${width}px`;
  el.style.height = `${height}px`;
  const w = Math.round(width * dpr);
  const h = Math.round(height * dpr);
  if (el.width !== w) el.width = w;
  if (el.height !== h) el.height = h;
  const ctx = el.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  // Drawn in the row's own pixels from here on.
  ctx.setTransform(dpr, 0, 0, dpr, -from * dpr, 0);
  const ink = getComputedStyle(el).color;
  // Half a view either side is asked for too, so a scroll finds its pictures made.
  const margin = width / 2;
  const requests = new Map<string, ThumbnailRequest>();
  const top = INSET;
  const tall = Math.max(0, height - 2 * INSET);

  for (const bar of bars) {
    const left = bar.start * zoom;
    const span = Math.max(bar.duration * zoom, 4);
    if (left > to + margin || left + span < from - margin) continue;
    const { media } = bar;
    const shifted = { speed: media.speed, sourceAt: (t: number) => media.sourceAt(t - bar.shift) };
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(left, top, span, tall, RADIUS);
    ctx.clip();

    if (media.picture) {
      const kind = media.picture;
      const thumb = Math.max(8, tall * media.aspect);
      const columns = stripColumns({
        start: bar.start,
        width: span,
        zoom,
        thumb,
        from: from - margin - left,
        to: to + margin - left,
        media: shifted,
        snap: kind === "image" ? () => 0 : thumbnailer.snap,
      });
      for (const c of columns) {
        requests.set(`${media.asset}@${c.time}`, { asset: media.asset, kind, time: c.time });
        const x = left + c.x;
        if (x > to || x + thumb < from) continue;
        const picture = thumbnailer.get(media.asset, c.time) ?? coarser(thumbnailer, media, c.time, thumb / zoom);
        if (picture) ctx.drawImage(picture.image, x, top, thumb, tall);
        else {
          ctx.globalAlpha = 0.12;
          ctx.fillStyle = ink;
          ctx.fillRect(x + 0.5, top, thumb - 1, tall);
          ctx.globalAlpha = 1;
        }
      }
    }

    if (media.sound) {
      if (!media.waveform && !waves.has(media.asset)) {
        // Marked as asked; the decoded level replaces the mark when it lands.
        waves.set(media.asset, null);
        void thumbnailer.waveform(media.asset).then((summary) => waves.set(media.asset, summary));
      }
      const wave = media.waveform ?? waves.get(media.asset);
      if (wave) {
        // Under the label: the lower part of a picture bar on a dark band, the whole of a sound's bar.
        const band = media.picture ? Math.round(tall * 0.42) : tall;
        const y = top + tall - band;
        if (media.picture) {
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = "black";
          ctx.fillRect(left, y, span, band);
        }
        const a = Math.max(left, from);
        const b = Math.min(left + span, to);
        const columns = Math.round((b - a) * dpr);
        const rows = Math.round(band * dpr);
        if (columns > 0 && rows > 0) {
          // At the canvas's own pixels: a column per device pixel.
          const levels = waveColumns(
            wave,
            shifted,
            bar.start,
            zoom * dpr,
            (a - left) * dpr,
            (a - left) * dpr + columns,
          );
          const pixels = wavePixels(levels, rows, media.picture ? [255, 255, 255] : rgbOf(ink));
          ctx.globalAlpha = 1;
          ctx.drawImage(scratch(new ImageData(pixels, columns, rows)), 0, 0, columns, rows, a, y, columns / dpr, band);
        }
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }
  thumbnailer.want(owner, [...requests.values()]);
}

/** A picture made at a coarser zoom near `time`, drawn while the exact one decodes. */
function coarser(thumbnailer: Thumbnailer, media: Media, time: number, seconds: number): Thumbnail | undefined {
  for (let step = seconds * media.speed * 2, i = 0; i < 6; i++, step *= 2) {
    const found = thumbnailer.get(media.asset, thumbnailer.snap(time, step));
    if (found) return found;
  }
  return undefined;
}

let scratchCanvas: HTMLCanvasElement | undefined;
/** A canvas off the page holding `image`, to draw it scaled and blended (putImageData would do neither). */
function scratch(image: ImageData): HTMLCanvasElement {
  scratchCanvas ??= document.createElement("canvas");
  const c = scratchCanvas;
  if (c.width < image.width) c.width = image.width;
  if (c.height < image.height) c.height = image.height;
  c.getContext("2d", { willReadFrequently: true })?.putImageData(image, 0, 0);
  return c;
}

const rgbs = new Map<string, readonly [number, number, number]>();
/** A CSS colour (the theme's, in any notation) as RGB, read once through a one-pixel canvas. */
function rgbOf(color: string): readonly [number, number, number] {
  let rgb = rgbs.get(color);
  if (!rgb) {
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (ctx) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
      rgb = [r, g, b];
    } else rgb = [160, 160, 160];
    rgbs.set(color, rgb);
  }
  return rgb;
}

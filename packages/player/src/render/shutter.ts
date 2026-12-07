// Motion blur as the export draws it, and as the paused preview draws it: each moment the shutter sees is drawn into a
// canvas from the live page (HTML-in-Canvas, `drawElementImage`), summed in 32 bits and divided once. The export page
// and the player call the same functions, so a paused preview frame and an exported one are the same picture.
import { layerFramesPending, type MotionBlur, shutterTimes } from "@uberscene/kit/schema";

/** A 2D context that can draw live DOM (HTML-in-Canvas: Chrome's CanvasDrawElement feature). */
export type DrawingContext = CanvasRenderingContext2D & {
  drawElementImage(element: Element, x: number, y: number): void;
};

/** The most moments a frame averages while playing: the canvas paints them itself, each frame, in time. */
export const PLAYING_SAMPLES = 3;

/** How long `settle` waits for an overlay's media or an engine layer before it fails the frame. */
// A model or a lighting map read on a software renderer, with other tabs drawing beside it, takes tens of seconds.
const SETTLE_TIMEOUT_MS = 60_000;
/** How long a moment waits for the pictures of the overlays drawn into the canvas. */
const OVERLAY_WAIT_MS = 3_000;

interface Composition {
  readonly composition: { readonly fps: number; readonly duration: number };
}

/** The composition seconds a frame at `t` averages, as the export draws it: the file's `samples`. */
export function frameShutter(state: Composition, t: number, blur: MotionBlur): number[] {
  return shutterTimes(t, state.composition.fps, blur, state.composition.duration);
}

/** The moments a frame at `t` averages while playing: the same shutter, with at most `PLAYING_SAMPLES` of them. */
export function playingShutter(state: Composition, t: number, blur: MotionBlur): number[] {
  return frameShutter(state, t, { ...blur, samples: Math.min(blur.samples, PLAYING_SAMPLES) });
}

/** What a moment is drawn from: the player's compositor and the pictures its overlays hand over. */
export interface MomentSource {
  readonly compositor: { step(t: number): Promise<void> };
  overlayPicturesAt(time: number): boolean;
}

/** How `captureMoment` draws a moment: into what, from what, and the hooks the export adds. */
export interface MomentOptions {
  /** The element drawn: a child of `ctx`'s canvas, which is the only canvas `drawElementImage` draws it into. */
  readonly root: Element;
  readonly ctx: DrawingContext;
  /** Before the compositor steps to the moment: the export sets the clock the file's own code runs on. */
  readonly before?: ((at: number) => void) | undefined;
  /** After React committed the moment: runs the file's animation-frame callbacks, and says whether any ran. */
  readonly flush?: (() => boolean) | undefined;
  /** Told what the moment is doing, for the message when it never finishes. */
  readonly stage?: ((stage: string) => void) | undefined;
  /** Called each time `painted` gave up on the paint event and fell back to animation frames. */
  readonly onPaintFallback?: (() => void) | undefined;
}

/**
 * Draws the single moment `at` into `ctx`: the compositor steps to it, React commits it, the file's animation-frame
 * callbacks run, the overlays drawn into the canvas hand over their pictures of it, the faces load, and the page is
 * captured with `drawElementImage`.
 */
export async function captureMoment(source: MomentSource, at: number, o: MomentOptions): Promise<void> {
  const stage = o.stage ?? (() => undefined);
  const canvas = o.ctx.canvas;
  o.before?.(at);
  stage("step");
  await source.compositor.step(at);
  stage("settle");
  await settle();
  // The file's animation-frame callbacks for this frame: after the commit, so a loop a layer started as it mounted
  // ticks in its first frame. The caller commits what they set before it returns (`flushSync`): a setState from a
  // callback that is no React event is otherwise left to React's scheduler, which no wait here is ordered after.
  if (o.flush?.()) await settle();
  // An overlay drawn into the canvas (a blend, a mask) hands its picture over once its DOM has painted, and the canvas
  // is painted again with it: wait for that picture of this moment, never one left from the frame before. One that
  // never hands one over (it draws nothing) is not waited for past OVERLAY_WAIT_MS.
  stage("overlays");
  const until = performance.now() + OVERLAY_WAIT_MS;
  while (!source.overlayPicturesAt(at) && performance.now() < until) await nextTask();
  stage("paint");
  await painted(canvas, o.onPaintFallback);
  // A face is fetched only when layout first sets text in it, which can be this paint: `settle` looked before the
  // fetch began. Text painted meanwhile is in the fallback face, so the frame waits for the face and paints again.
  while (document.fonts.status === "loading") {
    await document.fonts.ready;
    await painted(canvas, o.onPaintFallback);
  }
  stage("draw");
  o.ctx.clearRect(0, 0, canvas.width, canvas.height);
  try {
    o.ctx.drawElementImage(o.root, 0, 0);
  } catch (error) {
    throw new Error(
      `drawElementImage failed in ${navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0] ?? navigator.userAgent}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/** How `blurredFrame` captures its moments: `captureMoment`'s options, and how each is run and stopped. */
export interface BlurredFrameOptions extends MomentOptions {
  /** Runs the capture of one moment: the export bounds each by its deadline. Default: the capture alone. */
  readonly around?: ((at: number, capture: () => Promise<void>) => Promise<void>) | undefined;
  /** Whether to go on after a moment; false stops and resolves null (the preview moved on). */
  readonly going?: (() => boolean) | undefined;
  /** After each moment's pixels were read, in the same task: the preview puts back the picture it shows. */
  readonly afterRead?: (() => void) | undefined;
}

/**
 * The frame at `t` with motion blur: each of `frameShutter(state, t, blur)` captured (`captureMoment`) and read,
 * summed in 32 bits and divided once, so eight samples blend without the banding of repeated 8-bit blends. The
 * average is returned, not drawn; null when `going` said to stop.
 */
export async function blurredFrame(
  source: MomentSource,
  state: Composition,
  t: number,
  blur: MotionBlur,
  o: BlurredFrameOptions,
): Promise<ImageData | null> {
  const { width, height } = o.ctx.canvas;
  const sum = new Uint32Array(width * height * 4);
  const times = frameShutter(state, t, blur);
  for (const at of times) {
    const capture = () => captureMoment(source, at, o);
    await (o.around ? o.around(at, capture) : capture());
    if (o.going && !o.going()) return null;
    const { data } = o.ctx.getImageData(0, 0, width, height);
    o.afterRead?.();
    for (let i = 0; i < data.length; i++) sum[i] = (sum[i] as number) + (data[i] as number);
  }
  const average = new ImageData(width, height);
  for (let i = 0; i < sum.length; i++) average.data[i] = Math.round((sum[i] as number) / times.length);
  return average;
}

function nextTask(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}

/**
 * After a step: React has committed the new time (the player's time is an external store, whose update React
 * flushes before the next task; an ordinary setState is not, see `captureMoment`), every engine layer has drawn it,
 * every face its text uses has loaded, and every image or SVG file an overlay shows has loaded. A three.js renderer
 * created by a layer that just appeared takes a few frames; a bundled face (fonts.css) is fetched only once text first
 * uses it, so text that appears after the first frame would otherwise be captured in the fallback face.
 */
export async function settle(): Promise<void> {
  await nextTask();
  if (document.fonts.status === "loading") await document.fonts.ready;
  const until = performance.now() + SETTLE_TIMEOUT_MS;
  // An overlay still loading its file (a sticker's image, an SVG's markup) says so with `data-pending`.
  while (document.querySelector("[data-pending]")) {
    if (performance.now() > until)
      throw new Error(`an overlay's media did not load within ${SETTLE_TIMEOUT_MS / 1000} s`);
    await new Promise((r) => setTimeout(r, 4));
  }
  await Promise.all(
    [...document.images].filter((img) => !img.complete).map((img) => img.decode().catch(() => undefined)),
  );
  while (layerFramesPending() > 0) {
    if (performance.now() > until)
      throw new Error(
        `${layerFramesPending()} engine layer(s) did not finish drawing a frame within ${SETTLE_TIMEOUT_MS / 1000} s; a three.js layer waits for its canvas to have a size, so check that the page's canvas lays out its children`,
      );
    await new Promise((r) => setTimeout(r, 4));
  }
}

/**
 * The canvas's subtree has been laid out and painted, so drawElementImage sees this frame. A browser without the
 * `paint` event (or one that never fires it) falls back to two animation frames after a second, and `onFallback` is
 * told: such a frame may be stale.
 */
export function painted(canvas: HTMLCanvasElement, onFallback?: () => void): Promise<void> {
  const request = (canvas as unknown as { requestPaint?: () => void }).requestPaint;
  const frames = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  return new Promise((r) => {
    let done = false;
    const finish = (fallback: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (fallback) onFallback?.();
      r();
    };
    const timer = setTimeout(() => void frames().then(() => finish(true)), typeof request === "function" ? 1000 : 0);
    if (typeof request !== "function") return;
    canvas.addEventListener("paint", () => finish(false), { once: true });
    request.call(canvas);
  });
}

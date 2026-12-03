// The canvas the paused preview shows its motion blur on. The player's layers are its child (HTML-in-Canvas: the
// `layoutsubtree` canvas lays them out and hit-tests them, but shows only what is drawn into it), so it can capture
// them with `drawElementImage`, as the export captures its page. It shows them live, drawn at each paint; while a
// blurred frame is made it holds the picture it shows; then it shows the blurred frame until the player drops it.
import type { DrawingContext } from "./shutter";

/** What the surface shows. */
export type SurfaceMode = "live" | "held" | "blurred";

export class BlurSurface {
  readonly ctx: DrawingContext;
  private _mode: SurfaceMode = "live";
  /** What the surface showed when it began to hold, put back after each moment is captured. */
  private held: HTMLCanvasElement | null = null;
  private readonly onPaint = (): void => {
    if (this._mode === "live") this.drawLive();
  };

  constructor(
    readonly canvas: HTMLCanvasElement,
    /** The canvas's child that holds the player's layers: what is captured. */
    readonly root: Element,
  ) {
    const ctx = canvas.getContext("2d") as DrawingContext | null;
    if (!ctx) throw new Error("the motion blur surface has no 2d context");
    this.ctx = ctx;
    canvas.addEventListener("paint", this.onPaint);
    this.requestPaint();
  }

  get mode(): SurfaceMode {
    return this._mode;
  }

  /** Back to the live layers, drawn now and at each paint. */
  live(): void {
    if (this._mode === "live") return;
    this._mode = "live";
    this.drawLive();
    this.requestPaint();
  }

  /** Keeps what is shown while the moments are captured into the same canvas (`restore` after each). */
  hold(): void {
    const { width, height } = this.canvas;
    const held = this.held ?? document.createElement("canvas");
    this.held = held;
    if (held.width !== width) held.width = width;
    if (held.height !== height) held.height = height;
    const hctx = held.getContext("2d");
    hctx?.clearRect(0, 0, width, height);
    hctx?.drawImage(this.canvas, 0, 0);
    this._mode = "held";
  }

  /** Puts back the picture `hold` kept, in the task that captured a moment, so the moment never shows. */
  restore(): void {
    if (this._mode !== "held" || !this.held) return;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.drawImage(this.held, 0, 0);
  }

  /** Shows the blurred frame until `live`. */
  show(image: ImageData): void {
    this._mode = "blurred";
    this.ctx.putImageData(image, 0, 0);
  }

  /** Sizes the canvas to its box at the screen's pixel density; true when the size changed. */
  fit(width: number, height: number): boolean {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (this.canvas.width === w && this.canvas.height === h) return false;
    this.canvas.width = w;
    this.canvas.height = h;
    this.requestPaint();
    return true;
  }

  dispose(): void {
    this.canvas.removeEventListener("paint", this.onPaint);
  }

  private drawLive(): void {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    try {
      this.ctx.drawElementImage(this.root, 0, 0);
    } catch {
      // Nothing painted yet: the next paint draws it.
    }
  }

  private requestPaint(): void {
    const request = (this.canvas as unknown as { requestPaint?: () => void }).requestPaint;
    if (typeof request === "function") request.call(this.canvas);
  }
}

import type { ShaderTextures } from "../media/shader-textures";
import { fitRect } from "../model/box";
import type { BackgroundGradient, DrawOp, FramePlan, MaskSpec } from "../model/frame-plan";
import { hasCssFallback } from "../model/shaders";
import type { Matrix2D } from "../model/transform";
import type { AnyCanvas, CreateCanvas, Ctx2D, Frame } from "../types";
import { devWarn } from "../warn";
import { roundedRect, traceMask } from "./masks";
import { ShaderRunner } from "./shaders";

/** The outgoing side of a declared transition, drawn and run through its effects, waiting for the incoming side. */
interface Outgoing {
  readonly id: string;
  readonly canvas: AnyCanvas;
  readonly op: DrawOp;
}

export interface PaintInputs {
  readonly frames: ReadonlyMap<string, Frame | null>;
  /** For an op with `matte`: the matte's frame at the same source time, whose luminance becomes the op's alpha. */
  readonly mattes?: ReadonlyMap<string, Frame | null>;
  readonly nested: ReadonlyMap<string, AnyCanvas>;
  /**
   * For an `overlay` op: the overlay's picture, the whole frame as the DOM layer draws it (HTML-in-Canvas). An overlay
   * with none (a browser without HTML-in-Canvas, where it stays DOM) is not painted.
   */
  readonly overlays?: ReadonlyMap<string, AnyCanvas>;
  /** The textures effect params name (`"asset:ID"`), loaded. */
  readonly textures?: ShaderTextures;
}

/**
 * Executes a FramePlan on a 2D context of composition size. Each op is
 * drawn under its own transform, alpha, blend and filter; masks clip; an
 * adjustment op re-filters everything drawn so far through a scratch canvas.
 */
export class CanvasPainter {
  private scratch: AnyCanvas | null = null;
  /** An element drawn on its own before compositing: masks it cannot clip by, vignette, grain. */
  private layer: AnyCanvas | null = null;
  /** The alpha several masks (or a soft one) make, which the element is drawn through. */
  private maskLayer: AnyCanvas | null = null;
  /** One mask of them, drawn on its own before it joins the others. */
  private oneMask: AnyCanvas | null = null;
  private grain: AnyCanvas | null = null;
  /** A clip's matte drawn where the clip is, its luminance turned into alpha (`cutout`). */
  private matteLayer: AnyCanvas | null = null;
  /** The mattes of the frame being painted, by op id. */
  private mattes: ReadonlyMap<string, Frame | null> = new Map();
  /** Runs the effects and transitions the file declares; made on first use. */
  private shaders: ShaderRunner | null = null;
  /** The outgoing side of a declared transition between two clips, waiting for the incoming side. */
  private outgoing: Outgoing | null = null;
  private outgoingPicture: AnyCanvas | null = null;
  /** The textures of the frame being painted. */
  private textures: ShaderTextures | undefined;
  /** The plan being painted is a band over a clear ground: an adjustment keeps to the pixels already drawn. */
  private atop = false;

  constructor(
    readonly width: number,
    readonly height: number,
    private readonly createCanvas: CreateCanvas,
  ) {}

  paint(ctx: Ctx2D, plan: FramePlan, inputs: PaintInputs): void {
    this.textures = inputs.textures;
    this.atop = plan.atop === true;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.filter = "none";
    if (plan.clear) ctx.clearRect(0, 0, this.width, this.height);
    else paintBackground(ctx, plan, this.width, this.height);
    if (plan.backgroundBlur) this.blurBackground(ctx, plan, plan.backgroundBlur.id, inputs);
    this.outgoing = null;
    for (const op of plan.ops) {
      if (op.kind === "adjustment") this.adjust(ctx, op);
      else this.drawOp(ctx, op, inputs);
    }
    // An outgoing side whose incoming clip drew nothing (its frame not decoded yet) still shows, as it is.
    const left = this.outgoing as Outgoing | null;
    if (left) this.composite(ctx, left.op, left.canvas);
    this.outgoing = null;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  private drawOp(ctx: Ctx2D, given: DrawOp, inputs: PaintInputs): void {
    const op = this.withoutWebGl(given);
    // A picture made elsewhere: a nested composition's canvas, or an overlay's picture of the frame.
    const made = op.kind === "nested" || op.kind === "overlay";
    const frame = made ? null : (inputs.frames.get(op.id) ?? null);
    const nested =
      op.kind === "nested"
        ? (inputs.nested.get(op.id) ?? null)
        : op.kind === "overlay"
          ? (inputs.overlays?.get(op.id) ?? null)
          : null;
    if (!made && !frame) return;
    if (made && !nested) return;
    // A cutout without its matte's frame is not drawn, rather than drawn whole over what it should sit on.
    this.mattes = inputs.mattes ?? new Map();
    if (op.matte && !this.mattes.get(op.id)) return;
    if ((op.shaders || op.transition) && this.runner().available) {
      this.drawShaded(ctx, op, frame, nested);
      return;
    }
    if (op.shaders || op.transition) warnNoShaders(op);
    ctx.save();
    ctx.globalAlpha = op.opacity;
    ctx.globalCompositeOperation = op.blend;
    ctx.filter = op.filter || "none";
    clipFrame(ctx, op);
    setMatrix(ctx, op.matrix);
    const masked = needsMaskLayer(op);
    if (masked || op.post || op.matte) {
      ctx.restore();
      this.drawLayered(ctx, op, frame, nested, masked);
      return;
    }
    this.clip(ctx, op);
    this.blit(ctx, op, frame, nested);
    ctx.restore();
  }

  /**
   * An element with effects or a transition the file declares: drawn alone, run through its shaders, then composited.
   * The outgoing side of a transition between two clips is kept until the incoming side arrives, and the two are
   * blended in one pass.
   */
  private drawShaded(ctx: Ctx2D, op: DrawOp, frame: Frame | null, nested: AnyCanvas | null): void {
    const layer = this.alone(op, frame, nested, needsMaskLayer(op));
    if (!layer) return;
    const runner = this.runner();
    let picture: AnyCanvas | null = layer;
    try {
      if (op.shaders) picture = runner.effects(layer, op.shaders, this.textures) ?? layer;
      const x = op.transition;
      if (x?.paired && x.role === "out") {
        // Kept for the incoming side, which comes later in the same plan; drawn by it, not now.
        this.outgoing = { id: x.id, canvas: copyInto(this.outgoingCanvas(), picture), op };
        return;
      }
      if (x) {
        const from = x.paired
          ? this.outgoing?.id === x.id
            ? this.outgoing.canvas
            : null
          : x.role === "out"
            ? picture
            : null;
        const to = x.paired || x.role === "in" ? picture : null;
        picture = runner.transition(from, to, x) ?? picture;
        if (x.paired) this.outgoing = null;
      }
    } catch (error) {
      warnShaderError(op, error);
      picture = layer;
    }
    this.composite(ctx, op, picture);
  }

  /**
   * The op as a painter without WebGL draws it: its built-in shader effects that have a CSS filter as that filter, and
   * only the shaders without one left, which it then warns it cannot draw. The op as it is where WebGL is there.
   */
  private withoutWebGl(op: DrawOp): DrawOp {
    const builtInTransition = op.transition?.builtIn === true;
    if ((!op.shaders?.some(hasCssFallback) && !builtInTransition) || this.runner().available) return op;
    const own = (op.shaders ?? []).filter((s) => !hasCssFallback(s));
    const { shaders: _, transition: __, ...rest } = op;
    return {
      ...rest,
      filter: op.fallbackFilter ?? op.filter,
      ...(own.length > 0 ? { shaders: own } : {}),
      // A built-in shader transition crossfades instead; a file's own stays, to be warned about.
      ...(builtInTransition
        ? { opacity: op.fallbackOpacity ?? op.opacity }
        : op.transition
          ? { transition: op.transition }
          : {}),
    };
  }

  /** Frees the WebGL context its shaders ran in, if it opened one. */
  dispose(): void {
    this.shaders?.dispose();
    this.shaders = null;
  }

  private runner(): ShaderRunner {
    this.shaders ??= new ShaderRunner(this.width, this.height, this.createCanvas);
    return this.shaders;
  }

  private outgoingCanvas(): AnyCanvas {
    this.outgoingPicture ??= this.createCanvas(this.width, this.height);
    return this.outgoingPicture;
  }

  /** The footage's picture, blurred and scaled to cover the frame, under everything; skipped when the footage covers the frame itself. */
  private blurBackground(ctx: Ctx2D, plan: FramePlan, id: string, inputs: PaintInputs): void {
    const op = plan.ops.find((o) => o.id === id);
    if (!op || coversCanvas(op, this.width, this.height)) return;
    const nested = op.kind === "nested" ? (inputs.nested.get(id) ?? null) : null;
    const frame = op.kind === "nested" ? null : (inputs.frames.get(id) ?? null);
    const picture = nested ?? frame;
    if (!picture) return;
    const r = Math.round(0.04 * this.height);
    // Grown by 2r on each side, so the blur's transparent fringe falls outside the frame.
    const { x, y, w, h } = fitRect(this, picture, "cover");
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.filter = `blur(${r}px)`;
    if (nested) ctx.drawImage(nested, x - 2 * r, y - 2 * r, w + 4 * r, h + 4 * r);
    else frame!.draw(ctx, x - 2 * r, y - 2 * r, w + 4 * r, h + 4 * r);
    ctx.restore();
  }

  private blit(ctx: Ctx2D, op: DrawOp, frame: Frame | null, nested: AnyCanvas | null): void {
    const { w, h } = op.rect;
    if (nested && op.kind === "overlay") {
      // The overlay's picture is the whole frame with the overlay already in place: drawn as it is, under the clip and
      // mask the element's own matrix set.
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(nested, 0, 0, this.width, this.height);
      ctx.restore();
    } else if (nested) {
      // A crop is in the nested composition's pixels, which its canvas is made at.
      const c = op.crop;
      if (c) ctx.drawImage(nested, c.x, c.y, c.w, c.h, 0, 0, w, h);
      else ctx.drawImage(nested, 0, 0, w, h);
    } else if (frame) {
      // The manifest describes the original, while a normalized file or proxy may decode at a different size.
      const reference = op.cropReference;
      const crop =
        op.crop && reference
          ? {
              x: (op.crop.x * frame.width) / reference.width,
              y: (op.crop.y * frame.height) / reference.height,
              w: (op.crop.w * frame.width) / reference.width,
              h: (op.crop.h * frame.height) / reference.height,
            }
          : op.crop;
      frame.draw(ctx, 0, 0, w, h, crop);
    }
  }

  /**
   * Applies the border radius as a clip in local coordinates, and the mask too when it is one a clip draws (one hard,
   * whole `add` mask; `needsMaskLayer` sends any other to the mask layer, and `withMask` false leaves it there).
   */
  private clip(ctx: Ctx2D, op: DrawOp, withMask = true): void {
    if (op.borderRadius > 0) {
      ctx.beginPath();
      roundedRect(ctx, 0, 0, op.rect.w, op.rect.h, op.borderRadius);
      ctx.clip();
    }
    const mask = withMask && !needsMaskLayer(op) ? op.masks?.[0] : undefined;
    if (!mask) return;
    ctx.beginPath();
    if (traceMask(ctx, mask, op.rect)) ctx.clip();
  }

  /**
   * The element alone on the layer canvas, then composited: masks a clip cannot draw cut it there with the alpha they
   * make, and vignette and grain darken or speckle only its own pixels.
   */
  private drawLayered(ctx: Ctx2D, op: DrawOp, frame: Frame | null, nested: AnyCanvas | null, masked: boolean): void {
    const layer = this.alone(op, frame, nested, masked);
    if (layer) this.composite(ctx, op, layer);
  }

  /**
   * The element drawn alone on the layer canvas, at its place in the frame, its masks and vignette or grain applied.
   * `masked`: its masks are drawn as an alpha (`maskAlpha`) the element is kept through, not as a clip.
   */
  private alone(op: DrawOp, frame: Frame | null, nested: AnyCanvas | null, masked: boolean): AnyCanvas | null {
    this.layer ??= this.createCanvas(this.width, this.height);
    const layer = this.layer;
    const lctx = layer.getContext("2d") as Ctx2D | null;
    if (!lctx) return null;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, this.width, this.height);
    lctx.save();
    setMatrix(lctx, op.matrix);
    this.clip(lctx, op, !masked);
    this.blit(lctx, op, frame, nested);
    lctx.restore();
    const matte = op.matte ? (this.mattes.get(op.id) ?? null) : null;
    if (op.matte && matte) this.cutOut(lctx, op, matte);
    const alpha = masked ? this.maskAlpha(op) : null;
    if (alpha) {
      // Keep the element where the masks let it through, as much as they do.
      lctx.save();
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      lctx.globalCompositeOperation = "destination-in";
      lctx.drawImage(alpha, 0, 0);
      lctx.restore();
    }
    this.paintPost(lctx, op.post, op.matrix, op.rect);
    return layer;
  }

  /**
   * The alpha an element's masks make together, on a canvas of the frame's size: in file order, from nothing (or from
   * everything, when the first one subtracts or intersects, as After Effects does), each mask drawn on its own (its outline, inverted when it says so,
   * softened by its feather) and joined at its opacity: `add` unites (source-over), `subtract` takes away
   * (destination-out), `intersect` keeps the overlap (destination-in). Null when no canvas can be had.
   */
  private maskAlpha(op: DrawOp): AnyCanvas | null {
    const masks = op.masks ?? [];
    this.maskLayer ??= this.createCanvas(this.width, this.height);
    this.oneMask ??= this.createCanvas(this.width, this.height);
    const actx = this.maskLayer.getContext("2d") as Ctx2D | null;
    const octx = this.oneMask.getContext("2d") as Ctx2D | null;
    if (!actx || !octx) return null;
    reset(actx);
    actx.clearRect(0, 0, this.width, this.height);
    actx.fillStyle = "#fff";
    if (masks[0] && masks[0].mode !== "add") actx.fillRect(0, 0, this.width, this.height);
    for (const mask of masks) {
      reset(octx);
      octx.clearRect(0, 0, this.width, this.height);
      octx.fillStyle = "#fff";
      // Inverted: everything, less the outline. The blur softens the outline's edge only, never the frame's.
      if (mask.inverted) octx.fillRect(0, 0, this.width, this.height);
      octx.globalCompositeOperation = mask.inverted ? "destination-out" : "source-over";
      octx.filter = mask.feather > 0 ? `blur(${mask.feather}px)` : "none";
      setMatrix(octx, op.matrix);
      octx.beginPath();
      if (traceMask(octx, mask, op.rect)) octx.fill();
      reset(actx);
      actx.globalAlpha = mask.opacity;
      actx.globalCompositeOperation = MASK_JOIN[mask.mode];
      actx.drawImage(this.oneMask, 0, 0);
    }
    reset(actx);
    return this.maskLayer;
  }

  /**
   * `cutout`: keeps the element only where its matte is light. The matte frame is drawn where the element is (the
   * same matrix, fit and crop), its luminance becomes alpha, and that alpha cuts the layer. `shrink` pulls the edge in
   * (an erosion of that many pixels); `feather` blurs the cut.
   */
  private cutOut(lctx: Ctx2D, op: DrawOp, matte: Frame): void {
    const spec = op.matte!;
    this.matteLayer ??= this.createCanvas(this.width, this.height);
    const mctx = this.matteLayer.getContext("2d", { willReadFrequently: true }) as Ctx2D | null;
    if (!mctx) return;
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.clearRect(0, 0, this.width, this.height);
    mctx.save();
    setMatrix(mctx, op.matrix);
    this.blit(mctx, op, matte, null);
    mctx.restore();
    if (typeof mctx.getImageData === "function") {
      const image = mctx.getImageData(0, 0, this.width, this.height);
      lumaToAlpha(image.data);
      erodeAlpha(image.data, this.width, this.height, spec.shrink);
      mctx.putImageData(image, 0, 0);
    }
    lctx.save();
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = "destination-in";
    lctx.filter = spec.feather > 0 ? `blur(${spec.feather}px)` : "none";
    lctx.drawImage(this.matteLayer, 0, 0);
    lctx.restore();
  }

  /**
   * Vignette and grain, in order, on the pixels already on `lctx` (`source-atop`): a vignette over the rect `matrix`
   * places, grain over the whole canvas.
   */
  private paintPost(
    lctx: Ctx2D,
    post: DrawOp["post"],
    matrix: DrawOp["matrix"],
    rect: { readonly w: number; readonly h: number },
  ): void {
    for (const fx of post ?? []) {
      lctx.save();
      lctx.globalCompositeOperation = "source-atop";
      if (fx.type === "vignette") {
        setMatrix(lctx, matrix);
        const { w, h } = rect;
        const r = Math.hypot(w, h) / 2;
        const g = lctx.createRadialGradient(w / 2, h / 2, r * 0.4, w / 2, h / 2, r);
        g.addColorStop(0, "rgba(0,0,0,0)");
        g.addColorStop(1, `rgba(0,0,0,${fx.amount})`);
        lctx.fillStyle = g;
        lctx.fillRect(0, 0, w, h);
      } else {
        const pattern = lctx.createPattern(this.noise(fx.seed, fx.amount), "repeat");
        if (pattern) {
          lctx.fillStyle = pattern;
          lctx.fillRect(0, 0, this.width, this.height);
        }
      }
      lctx.restore();
    }
  }

  /** A picture of the whole frame composited as the op: its opacity, blend, filter, wipe and rounded corners. */
  private composite(ctx: Ctx2D, op: DrawOp, layer: AnyCanvas): void {
    ctx.save();
    ctx.globalAlpha = op.opacity;
    ctx.globalCompositeOperation = op.blend;
    ctx.filter = op.filter || "none";
    clipFrame(ctx, op);
    if (op.borderRadius > 0) {
      setMatrix(ctx, op.matrix);
      ctx.beginPath();
      roundedRect(ctx, 0, 0, op.rect.w, op.rect.h, op.borderRadius);
      ctx.clip();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
  }

  /** A tile of black and white specks, the same for the same seed; alpha up to `amount`. */
  private noise(seed: number, amount: number): AnyCanvas {
    this.grain ??= this.createCanvas(GRAIN_TILE, GRAIN_TILE);
    const gctx = this.grain.getContext("2d") as Ctx2D | null;
    if (!gctx) return this.grain;
    const img = gctx.createImageData(GRAIN_TILE, GRAIN_TILE);
    const rand = mulberry32(seed);
    for (let i = 0; i < img.data.length; i += 4) {
      const r = rand();
      const v = r < 0.5 ? 0 : 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = Math.round(Math.abs(r - 0.5) * 2 * amount * 255);
    }
    gctx.putImageData(img, 0, 0);
    return this.grain;
  }

  private adjust(ctx: Ctx2D, given: DrawOp): void {
    const op = this.withoutWebGl(given);
    if (op.shaders) {
      if (this.runner().available) {
        this.adjustShaded(ctx, op);
        return;
      }
      warnNoShaders(op);
    }
    if (!op.filter && op.opacity >= 1 && !op.post?.length) return;
    this.scratch ??= this.createCanvas(this.width, this.height);
    const sctx = this.scratch.getContext("2d") as Ctx2D | null;
    if (!sctx) return;
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.globalCompositeOperation = "copy";
    sctx.filter = "none";
    sctx.globalAlpha = 1;
    sctx.drawImage(canvasOf(ctx), 0, 0);
    this.paintPost(sctx, op.post, op.matrix, op.rect);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = this.atop ? "source-atop" : "source-over";
    ctx.globalAlpha = op.opacity;
    ctx.filter = op.filter || "none";
    ctx.drawImage(this.scratch, 0, 0);
    ctx.restore();
  }

  /** An adjustment with declared effects: everything drawn so far, through the shaders, back over itself. */
  private adjustShaded(ctx: Ctx2D, op: DrawOp): void {
    this.scratch ??= this.createCanvas(this.width, this.height);
    const scratch = copyInto(this.scratch, canvasOf(ctx));
    const sctx = scratch.getContext("2d") as Ctx2D | null;
    if (sctx && op.post?.length) this.paintPost(sctx, op.post, op.matrix, op.rect);
    let picture: AnyCanvas = scratch;
    try {
      picture = this.runner().effects(scratch, op.shaders ?? [], this.textures) ?? scratch;
    } catch (error) {
      warnShaderError(op, error);
      return;
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = this.atop ? "source-atop" : "source-over";
    ctx.globalAlpha = op.opacity;
    ctx.filter = op.filter || "none";
    ctx.drawImage(picture, 0, 0);
    ctx.restore();
  }
}

const GRAIN_TILE = 128;

/** `target` holding a copy of `source`, both the frame's size. */
function copyInto(target: AnyCanvas, source: AnyCanvas): AnyCanvas {
  const c = target.getContext("2d") as Ctx2D | null;
  if (!c) return source;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "copy";
  c.globalAlpha = 1;
  c.filter = "none";
  c.drawImage(source, 0, 0);
  c.globalCompositeOperation = "source-over";
  return target;
}

function warnNoShaders(op: DrawOp): void {
  devWarn(
    `shaders:${op.id}`,
    `"${op.id}" uses a shader effect or transition; this renderer has no WebGL, so it draws without it (the browser export draws it)`,
  );
}

function warnShaderError(op: DrawOp, error: unknown): void {
  devWarn(`shader-error:${op.id}`, `"${op.id}": ${error instanceof Error ? error.message : String(error)}`);
}

/** A small seeded PRNG on 0..1. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How a mask joins the alpha of the masks before it, by its `mode`. */
const MASK_JOIN: Readonly<Record<MaskSpec["mode"], GlobalCompositeOperation>> = {
  add: "source-over",
  subtract: "destination-out",
  intersect: "destination-in",
};

/**
 * Whether an element's masks need the mask layer: anything but one hard, whole, plain `add` mask, which a clip draws
 * as it is (the fast path). Several masks, a feather, an opacity under 1, an inverted mask or another mode all do.
 */
export function needsMaskLayer(op: Pick<DrawOp, "masks">): boolean {
  const masks = op.masks ?? [];
  if (masks.length === 0) return false;
  if (masks.length > 1) return true;
  const m = masks[0]!;
  return m.mode !== "add" || m.feather > 0 || m.opacity < 1 || m.inverted;
}

/** A context back to drawing plainly: no transform, full alpha, source-over, no filter. */
function reset(ctx: Ctx2D): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.filter = "none";
}

export function setMatrix(ctx: Ctx2D, m: Matrix2D): void {
  ctx.setTransform(m.a, m.b, m.c, m.d, m.e, m.f);
}

/** Clips to the op's shown part in composition pixels (a wipe), leaving the transform at identity. */
function clipFrame(ctx: Ctx2D, op: DrawOp): void {
  if (!op.clip) return;
  if (op.clipMatrix) setMatrix(ctx, op.clipMatrix);
  else ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.beginPath();
  for (const r of op.clip) ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
}

function canvasOf(ctx: Ctx2D): AnyCanvas {
  return ctx.canvas as AnyCanvas;
}

/** Whether a draw op puts its picture over the whole canvas as it is: no transform, crop, clip, fade, filter or blend. */
export function coversCanvas(op: DrawOp, width: number, height: number): boolean {
  if (op.matte) return false;
  const m = op.matrix;
  return (
    m.a === 1 &&
    m.b === 0 &&
    m.c === 0 &&
    m.d === 1 &&
    m.e === 0 &&
    m.f === 0 &&
    op.rect.w === width &&
    op.rect.h === height &&
    !op.crop &&
    op.opacity >= 1 &&
    op.blend === "source-over" &&
    !op.filter &&
    op.borderRadius === 0 &&
    !op.masks?.length &&
    !op.clip &&
    !op.post
  );
}

/** The composition background (a colour or a gradient) over the whole frame. */
export function paintBackground(
  ctx: Ctx2D,
  plan: Pick<FramePlan, "background" | "backgroundGradient">,
  w: number,
  h: number,
): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.filter = "none";
  ctx.fillStyle = plan.backgroundGradient ? backgroundFill(ctx, plan.backgroundGradient, w, h) : plan.background;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** The same background as CSS, for the preview's ground under backdrop overlays. */
export function backgroundCss(plan: Pick<FramePlan, "background" | "backgroundGradient">): string {
  const g = plan.backgroundGradient;
  if (!g) return plan.background;
  const stops = [...g.stops]
    .sort((a, b) => a.offset - b.offset)
    .map((s) => `${withOpacity(s.color, s.opacity)} ${Math.round(Math.max(0, Math.min(1, s.offset)) * 10000) / 100}%`)
    .join(", ");
  if (g.type === "radial")
    return `radial-gradient(farthest-corner at ${(g.center?.x ?? 0.5) * 100}% ${(g.center?.y ?? 0.5) * 100}%, ${stops})`;
  if (g.type === "conic")
    return `conic-gradient(from ${g.angle ?? 0}deg at ${(g.center?.x ?? 0.5) * 100}% ${(g.center?.y ?? 0.5) * 100}%, ${stops})`;
  return `linear-gradient(${g.angle ?? 180}deg, ${stops})`;
}

/** A canvas gradient for the frame, laid out the way CSS lays out the same gradient on a box of this size. */
export function backgroundFill(ctx: Ctx2D, g: BackgroundGradient, w: number, h: number): CanvasGradient | string {
  const c = g.center ?? { x: 0.5, y: 0.5 };
  const cx = c.x * w,
    cy = c.y * h;
  let grad: CanvasGradient;
  if (g.type === "radial") {
    // CSS's default size: the farthest corner.
    const r = Math.max(Math.hypot(cx, cy), Math.hypot(w - cx, cy), Math.hypot(cx, h - cy), Math.hypot(w - cx, h - cy));
    grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  } else if (
    g.type === "conic" &&
    typeof (ctx as { createConicGradient?: unknown }).createConicGradient === "function"
  ) {
    grad = (
      ctx as unknown as { createConicGradient(a: number, x: number, y: number): CanvasGradient }
    ).createConicGradient((((g.angle ?? 0) - 90) * Math.PI) / 180, cx, cy);
  } else {
    const rad = ((g.angle ?? 180) * Math.PI) / 180;
    const dx = Math.sin(rad),
      dy = -Math.cos(rad);
    // The CSS gradient line: through the centre, long enough that its ends touch the corners.
    const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
    grad = ctx.createLinearGradient(w / 2 - dx * half, h / 2 - dy * half, w / 2 + dx * half, h / 2 + dy * half);
  }
  for (const s of [...g.stops].sort((a, b) => a.offset - b.offset))
    grad.addColorStop(Math.max(0, Math.min(1, s.offset)), withOpacity(s.color, s.opacity));
  return grad;
}

function withOpacity(color: string, opacity: number | undefined): string {
  if (opacity === undefined || opacity >= 1) return color;
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!hex) return color;
  const h =
    (hex[1] as string).length === 3
      ? (hex[1] as string)
          .split("")
          .map((x) => x + x)
          .join("")
      : (hex[1] as string);
  return `rgba(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}, ${Math.max(0, opacity)})`;
}

/**
 * A matte's pixels made into a mask, in place: each pixel's alpha becomes its luminance, times the alpha it had, so
 * outside the element stays clear.
 */
export function lumaToAlpha(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    const a = ((0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!) / 255) * (data[i + 3]! / 255);
    data[i + 3] = Math.round(a * 255);
  }
}

/**
 * Pulls a mask's edge in by `radius` pixels, in place: each pixel's alpha becomes the least alpha within a square of
 * that radius around it (an erosion), so a soft edge keeps its softness and moves inward. One pass across and one
 * down, each a running minimum over blocks (van Herk), so the cost does not grow with the radius.
 */
export function erodeAlpha(data: Uint8ClampedArray, width: number, height: number, radius: number): void {
  const r = Math.round(radius);
  if (r < 1) return;
  const size = 2 * r + 1;
  const line = new Uint8Array(Math.max(width, height) + 2 * r);
  const ahead = new Uint8Array(line.length);
  const behind = new Uint8Array(line.length);
  const run = (count: number, at: (i: number) => number) => {
    // The line, padded with its end values: a subject cut by the frame's edge (a body at the bottom) stays at it.
    for (let i = 0; i < count; i++) line[i + r] = data[at(i)]!;
    line.fill(line[r]!, 0, r);
    line.fill(line[count + r - 1]!, count + r, count + 2 * r);
    const n = count + 2 * r;
    for (let i = 0; i < n; i++) ahead[i] = i % size === 0 ? line[i]! : Math.min(ahead[i - 1]!, line[i]!);
    for (let i = n - 1; i >= 0; i--)
      behind[i] = i === n - 1 || (i + 1) % size === 0 ? line[i]! : Math.min(behind[i + 1]!, line[i]!);
    for (let i = 0; i < count; i++) data[at(i)] = Math.min(behind[i]!, ahead[i + 2 * r]!);
  };
  for (let y = 0; y < height; y++) run(width, (x) => (y * width + x) * 4 + 3);
  for (let x = 0; x < width; x++) run(height, (y) => (y * width + x) * 4 + 3);
}

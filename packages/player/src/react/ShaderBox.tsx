import { type ReactNode, useLayoutEffect, useRef } from "react";

import { holdLayerFrame } from "@uberscene/kit";
import { layerFramesPending } from "@uberscene/kit/schema";

import { defaultCreateCanvas } from "../media/frame-source";
import type { ShaderPass } from "../model/shaders";
import { ShaderRunner } from "../render/shaders";
import type { AnyCanvas } from "../types";
import { devWarn } from "../warn";
import { htmlInCanvas } from "./html-in-canvas";

type DrawingContext = CanvasRenderingContext2D & { drawElementImage(element: Element, x: number, y: number): void };

/** One WebGL runner per frame size for the whole page: a browser allows only a few WebGL contexts at once. */
const runners = new Map<string, ShaderRunner>();
/** The frame sizes kept at once; past this the size used longest ago gives its context back. */
const MAX_RUNNERS = 4;
/** Boxes whose draw is pending: each holds the frame, and they are not what a box waits for. */
let boxesPending = 0;
/** How many times a box looks again for an engine inside it to finish, a paint apart, before it draws anyway. */
const ENGINE_WAITS = 600;

function runnerFor(width: number, height: number): ShaderRunner {
  const key = `${width}x${height}`;
  let runner = runners.get(key);
  if (runner) runners.delete(key);
  else runner = new ShaderRunner(width, height, defaultCreateCanvas);
  // Last used last: the first entry is the one to give back.
  runners.set(key, runner);
  while (runners.size > MAX_RUNNERS) {
    const [oldest, old] = runners.entries().next().value as [string, ShaderRunner];
    runners.delete(oldest);
    old.dispose();
  }
  return runner;
}

/**
 * An overlay drawn through the effects the file declares (`effect()`): its DOM lives inside a canvas
 * (HTML-in-Canvas), which draws it, runs the shaders over the picture and shows the result. The box is the frame's
 * size, so the overlay keeps its place in it. A browser without HTML-in-Canvas shows the overlay without the effects.
 *
 * With `onPicture`, the result is not shown here: it is handed over (an overlay drawn into the player's canvas, which
 * paints it with its blend, mask, vignette and grain), and the box stays clear. Its DOM is still laid out inside it,
 * measurable and hit-testable. The frame is held until `onPicture` resolves.
 */
export function ShaderBox(p: {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly passes: readonly ShaderPass[];
  readonly onPicture?: ((picture: HTMLCanvasElement) => Promise<void>) | undefined;
  readonly children: ReactNode;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  /** What `onPicture` is given: the box's picture, kept apart from the box, which is cleared. */
  const pictureRef = useRef<HTMLCanvasElement | null>(null);
  const supported = htmlInCanvas();
  // Every render: the time, the params or the content may have changed. The export waits for the frame (holdLayerFrame).
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const inner = innerRef.current;
    if (!supported || !canvas || !inner) return;
    const release = holdLayerFrame();
    boxesPending++;
    let done = false;
    let waits = 0;
    let repainted = false;
    let frame = 0;
    const finish = () => {
      if (done) return;
      done = true;
      boxesPending--;
      release();
    };
    const request = (canvas as unknown as { requestPaint?: () => void }).requestPaint;
    // The canvas's children are laid out and painted by the time `paint` fires; without it, two animation frames.
    const arm = () => {
      canvas.addEventListener("paint", draw, { once: true });
      if (typeof request === "function") request.call(canvas);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => requestAnimationFrame(draw));
    };
    const draw = () => {
      if (done) return;
      // An engine inside the box (a three.js canvas made a moment ago) has not drawn this frame yet: its picture
      // would be missing from the box. Look again once it has, and after the paint that shows it.
      if (layerFramesPending() > boxesPending && waits++ < ENGINE_WAITS) {
        canvas.removeEventListener("paint", draw);
        arm();
        return;
      }
      // A face is fetched only when layout first sets text in it, which can be this paint: text drawn now would be in
      // the fallback face. Draw once the face is in, after the paint that sets the text in it.
      if (typeof document !== "undefined" && document.fonts?.status === "loading") {
        canvas.removeEventListener("paint", draw);
        cancelAnimationFrame(frame);
        void document.fonts.ready.then(() => {
          if (!done) arm();
        });
        return;
      }
      // A canvas inside the box (three.js draws into one) shows what it drew only after the browser has painted
      // it: at this paint the box would still be given the canvas's frame before. One more paint, then draw.
      if (!repainted && inner.querySelector("canvas")) {
        repainted = true;
        canvas.removeEventListener("paint", draw);
        arm();
        return;
      }
      let handed: Promise<void> | null = null;
      try {
        const ctx = canvas.getContext("2d") as DrawingContext | null;
        if (!ctx) return;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, p.width, p.height);
        ctx.drawElementImage(inner, 0, 0);
        // No pass at this moment (every effect is at a value that changes nothing): the picture is shown as it is.
        const result = p.passes.length > 0 ? runnerFor(p.width, p.height).effects(canvas as AnyCanvas, p.passes) : null;
        if (result) {
          ctx.clearRect(0, 0, p.width, p.height);
          ctx.drawImage(result as CanvasImageSource, 0, 0);
        }
        if (p.onPicture) {
          const picture = pictureOf(pictureRef, p.width, p.height);
          const pctx = picture.getContext("2d");
          if (pctx) {
            pctx.clearRect(0, 0, p.width, p.height);
            pctx.drawImage(canvas, 0, 0);
          }
          ctx.clearRect(0, 0, p.width, p.height);
          handed = p.onPicture(picture);
        }
      } catch (error) {
        devWarn(`shader-error:${p.id}`, `"${p.id}": ${error instanceof Error ? error.message : String(error)}`);
      } finally {
        if (handed)
          handed.then(finish, (error: unknown) => {
            devWarn(`shader-error:${p.id}`, `"${p.id}": ${error instanceof Error ? error.message : String(error)}`);
            finish();
          });
        else finish();
      }
    };
    arm();
    return () => {
      canvas.removeEventListener("paint", draw);
      cancelAnimationFrame(frame);
      finish();
    };
  });
  if (!supported) {
    if (p.onPicture) return <>{p.children}</>;
    devWarn(
      `html-in-canvas:${p.id}`,
      `"${p.id}" has an effect the file declares; this browser has no HTML-in-Canvas (Chrome's CanvasDrawElement feature), so it shows without it (the export draws it)`,
    );
    return <>{p.children}</>;
  }
  const box = { position: "absolute", left: 0, top: 0, width: p.width, height: p.height } as const;
  return (
    <canvas
      ref={canvasRef}
      data-shader-box={p.id}
      {...(p.onPicture ? { "data-on-canvas": "" } : {})}
      width={p.width}
      height={p.height}
      style={{ ...box, pointerEvents: "none" }}
      {...{ layoutsubtree: "", content: "drawable" }}
    >
      {/* Handed over, the picture is blended by the canvas: a CSS blend inside is kept to the overlay's own pixels. */}
      <div ref={innerRef} style={p.onPicture ? { ...box, isolation: "isolate" } : box} {...{ drawable: "" }}>
        {p.children}
      </div>
    </canvas>
  );
}

/** The canvas a box hands its picture over in, made once at the frame's size. */
function pictureOf(ref: { current: HTMLCanvasElement | null }, width: number, height: number): HTMLCanvasElement {
  let picture = ref.current;
  if (!picture) {
    picture = document.createElement("canvas");
    ref.current = picture;
  }
  if (picture.width !== width) picture.width = width;
  if (picture.height !== height) picture.height = height;
  return picture;
}

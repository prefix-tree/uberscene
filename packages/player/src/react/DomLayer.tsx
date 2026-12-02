import { memo, type ReactNode, useCallback, useEffect, useMemo } from "react";

import { effectEntry } from "@uberscene/kit/schema";
import { endTicks, type Placement, type ResolvedState, secondsSinceStart, startTicks } from "@uberscene/sdk/resolver";

import { sceneOf } from "../elements";
import { trackBands } from "../model/backdrop";
import { trackCamera } from "../model/camera";
import { buildFramePlan, type DrawOp } from "../model/frame-plan";
import type { ClipRect } from "../model/motion";
import { drawnOnCanvas } from "../model/overlay-ops";
import { effectPipeline } from "../model/shaders";
import { frameIndex, frameTime } from "../model/time";
import { type Matrix2D, matrixToCss } from "../model/transform";
import { type VisibleItem, visiblePlacements } from "../model/visible";
import { sceneInteriors } from "../overlays/layer-interiors";
import { type ElementProps, scopedId } from "../overlays/layout";
import { refsAt, rootSpace, type Space } from "../overlays/space";
import { devWarn } from "../warn";
import { DOM_DRAWING } from "./elements";
import { useCompositionTime, usePlayer } from "./hooks";
import { htmlInCanvas } from "./html-in-canvas";
import { ShaderBox } from "./ShaderBox";

export interface DomLayerProps {
  readonly state: ResolvedState;
  readonly interiors: ReadonlyMap<string, ReactNode>;
  /**
   * Which overlays: those beneath the footage (`"backdrop"`), the rest and the captions (`"front"`, the default),
   * or, in a player with a canvas per band (`trackBands`), those above canvas `slot`. The captions go with the
   * top slot. `"scene"` is every track and the captions, as a nested scene draws them inside the element that places
   * it, with no bands of its own.
   */
  readonly layer?: "backdrop" | "front" | "scene";
  readonly slot?: number;
  /** The composition time drawn; default the player's. A nested scene is drawn at its own source time. */
  readonly time?: number;
  /** The ids of the nested elements that place this state, which its DOM ids are written under (`ElementProps.scope`). */
  readonly scope?: string;
}

/** Overlay elements as DOM, one absolutely positioned group per track in compositing order, above the canvas (or, for the backdrop, below it). */
export function DomLayer({ state, interiors, layer = "front", slot, time: given, scope }: DomLayerProps) {
  const now = useCompositionTime();
  const time = given ?? now;
  const core = usePlayer();
  const exact = core.exactTime;
  const resolveNested = core.resolveNested;
  // Where the overlays that follow another are placed from, worked out once a frame (at the frame's own time unless
  // the player draws every moment), and handed to each element.
  const at = exact ? time : frameTime(frameIndex(time, state.composition.rate), state.composition.rate);
  const { spaces } = useMemo(() => refsAt(state, at), [state, at]);
  const root = useMemo(() => rootSpace(state), [state]);
  // The overlays, and the elements that draw a scene of their own (a nested sequence), whose overlays are drawn here.
  const items = visiblePlacements(state, time).filter(
    (v) => DOM_DRAWING[v.placement.kind]?.where === "track" || sceneOf(v.placement, resolveNested) !== null,
  );
  const scenes = items.some((v) => sceneOf(v.placement, resolveNested) !== null);
  // Where a scene is placed is where the canvas paints its footage: the same plan, so both agree.
  const plan = useMemo(
    () => (scenes ? buildFramePlan(state, at, resolveNested) : null),
    [scenes, state, at, resolveNested],
  );
  const byTrack = new Map<string, VisibleItem[]>();
  for (const item of items) {
    const list = byTrack.get(item.track.id) ?? [];
    list.push(item);
    byTrack.set(item.track.id, list);
  }
  const bands = trackBands(state, resolveNested);
  const slotOf = (id: string) => bands.slotOf.get(id) ?? bands.count - 1;
  const tracks =
    layer === "scene"
      ? state.tracks
      : state.tracks.filter((t) =>
          slot !== undefined ? slotOf(t.id) === slot : slotOf(t.id) < 0 === (layer === "backdrop"),
        );
  const top = layer === "scene" || (slot !== undefined ? slot === bands.count - 1 : layer === "front");
  // What stands over every track for the whole video (the captions) goes with the top canvas.
  const over = top ? [...state.items.values()].filter((p) => p.parsed && DOM_DRAWING[p.kind]?.where === "top") : [];
  return (
    <>
      {tracks.map((track) => {
        const list = byTrack.get(track.id);
        if (!list) return null;
        return (
          <div
            key={track.id}
            data-track={scopedId(track.id, scope)}
            style={{ position: "absolute", inset: 0, zIndex: track.order + 1, pointerEvents: "none" }}
          >
            {list.map((item) => {
              if (DOM_DRAWING[item.placement.kind]?.where !== "track") {
                const op = plan?.ops.find((o) => o.id === item.placement.id && o.nested);
                return op ? (
                  <NestedOverlays
                    key={item.placement.id}
                    placement={item.placement}
                    op={op}
                    scope={scopedId(item.placement.id, scope)}
                  />
                ) : null;
              }
              return (
                <Element
                  key={item.placement.id}
                  item={item}
                  state={state}
                  time={time}
                  exact={exact}
                  space={spaces.get(item.placement.id) ?? root}
                  interior={interiors.get(item.placement.id)}
                  scope={scope}
                  onCanvas={layer !== "scene" && drawnOnCanvas(item.placement, item.children)}
                />
              );
            })}
          </div>
        );
      })}
      {over.map((c) => (
        <div
          key={c.id}
          style={{ position: "absolute", inset: 0, zIndex: state.tracks.length + 1, pointerEvents: "none" }}
        >
          {DOM_DRAWING[c.kind]?.render({ placement: c, children: [], state, time, scope }, {})}
        </div>
      ))}
    </>
  );
}

/**
 * The overlays of the scene an element draws inside itself (a nested sequence), over the footage the canvas paints for
 * it: a box at the element's place, as its draw op has it (its matrix, with its track's camera already in, its corner
 * radius, opacity, filter and a wipe's clip), and inside it the scene at its own size and time, scaled and cropped to
 * that box as the canvas draws its picture. Its mask, feather, vignette, grain, shader effects and shader transition
 * are painted on its footage alone. Keyed by the element's id, so what it holds (a three.js layer) stays mounted.
 */
function NestedOverlays({
  placement,
  op,
  scope,
}: {
  readonly placement: Placement;
  readonly op: DrawOp;
  readonly scope: string;
}) {
  const inner = op.nested!;
  const { width, height } = inner.state.composition;
  const crop = op.crop;
  const scale = `scale(${op.rect.w / (crop?.w ?? width)}, ${op.rect.h / (crop?.h ?? height)})`;
  return (
    // Always this div, with a clip or none: a wrapper that came and went would mount the scene's overlays anew.
    <div
      data-nested={scope}
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        opacity: op.opacity,
        ...(op.clip ? { clipPath: clipPathCss(op.clip, op.clipMatrix) } : {}),
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: op.rect.w,
          height: op.rect.h,
          transformOrigin: "0 0",
          transform: matrixToCss(op.matrix),
          overflow: "hidden",
          ...(op.borderRadius ? { borderRadius: op.borderRadius } : {}),
          ...(op.filter ? { filter: op.filter } : {}),
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width,
            height,
            transformOrigin: "0 0",
            transform: crop ? `${scale} translate(${-crop.x}px, ${-crop.y}px)` : scale,
          }}
        >
          <DomLayer
            state={inner.state}
            interiors={sceneInteriors(placement)}
            layer="scene"
            time={inner.time}
            scope={scope}
          />
        </div>
      </div>
    </div>
  );
}

/** A wipe's clip as a CSS `path()` in composition pixels: its rectangles, through the camera when it has one. */
function clipPathCss(clip: readonly ClipRect[], m: Matrix2D | undefined): string {
  const n = (v: number): string => String(Math.round(v * 100) / 100);
  const at = (x: number, y: number): string => {
    if (!m) return `${n(x)} ${n(y)}`;
    return `${n(m.a * x + m.c * y + m.e)} ${n(m.b * x + m.d * y + m.f)}`;
  };
  const d = clip
    .map((r) => `M${at(r.x, r.y)}L${at(r.x + r.w, r.y)}L${at(r.x + r.w, r.y + r.h)}L${at(r.x, r.y + r.h)}Z`)
    .join("");
  return `path("${d || "M0 0Z"}")`;
}

export interface ElementCellProps {
  item: VisibleItem;
  state: ResolvedState;
  time: number;
  interior: ReactNode;
  /** Re-render for any change of time, not only a new frame (the player's `exactTime`). */
  exact?: boolean;
  /** The space its `box` is read in: the composition's, or that of the element it follows (overlays/space.ts). */
  space: Space;
  /** The ids of the nested elements that place it (`ElementProps.scope`). */
  scope?: string | undefined;
  /**
   * It needs the canvas beneath it (a blend, a mask, a vignette or grain: `drawnOnCanvas`), and is in the player's own
   * scene: its picture is painted on its track's canvas (`overlayOps`) and its DOM is kept, but not shown.
   */
  onCanvas?: boolean | undefined;
}

/** Re-renders only when the element's own relative frame or placement changes. */
const Element = memo(
  function Element({ item, state, time, interior, space, scope, onCanvas = false }: ElementCellProps) {
    const core = usePlayer();
    const id = item.placement.id;
    // Drawn into the canvas where the browser can (HTML-in-Canvas); elsewhere it stays DOM, as a plain overlay.
    const intoCanvas = onCanvas && htmlInCanvas();
    // Its picture goes when it does: the canvas paints no overlay op without one.
    useEffect(() => (intoCanvas ? () => void core.setOverlayPicture(id, null) : undefined), [core, id, intoCanvas]);
    const onPicture = useCallback(
      (picture: HTMLCanvasElement) => core.setOverlayPicture(id, picture, time),
      [core, id, time],
    );
    const props: ElementProps = {
      placement: item.placement,
      children: item.children,
      state,
      time,
      transition: item.transition,
      space,
      scope,
    };
    const drawing = DOM_DRAWING[item.placement.kind];
    const content = drawing?.render(props, { interior }) ?? null;
    // An element with no effects of its own (an adjustment, whose effects the canvas draws) is its content alone.
    const piped = drawing?.effects === "pipeline";
    if (piped && !intoCanvas) warnNotOnCanvas(id, item.placement, item.children, onCanvas);
    // An overlay's effects run in file order over its picture, drawn through HTML-in-Canvas. Without HTML-in-Canvas
    // they draw as CSS (overlays/layout.ts), and only the ones with no CSS form are left here, to be reported.
    const passes = !piped
      ? undefined
      : effectPipeline(state, item.children, item.placement.id, secondsSinceStart(item.placement, time), {
          shaders: htmlInCanvas(),
        }).shaders;
    // The box stays for as long as the element has an effect a shader draws, also at a moment when that effect
    // changes nothing and has no pass: taking the box away and putting it back would make the overlay's content
    // anew each time, and a three.js scene would be set up again in the middle of the video.
    if (!content || !piped) return content;
    const list = passes ?? [];
    if (list.length === 0 && !intoCanvas && !hasShaderEffect(item.children)) return content;
    const { width, height } = state.composition;
    return (
      <ShaderBox
        id={scopedId(id, scope)}
        width={width}
        height={height}
        passes={list}
        onPicture={intoCanvas ? onPicture : undefined}
      >
        {content}
      </ShaderBox>
    );
  },
  (a, b) => sameElement(a, b),
);

/** Whether an element has an enabled effect that is drawn by a shader: a built-in one, or one the file declares. */
function hasShaderEffect(children: readonly Placement[]): boolean {
  if (!htmlInCanvas()) return false;
  return children.some(
    (c) =>
      c.kind === "effect" &&
      c.props.enabled !== false &&
      (typeof c.props.type !== "string" || effectEntry(c.props.type)?.draw.kind === "shader"),
  );
}

/**
 * An overlay that needs the canvas beneath it (`drawnOnCanvas`) but is drawn as DOM: in a browser without
 * HTML-in-Canvas, or inside a nested scene. It shows without its blend, mask, vignette and grain; the preview says so
 * once.
 */
function warnNotOnCanvas(id: string, p: Placement, children: readonly Placement[], inPlayer: boolean): void {
  if (!drawnOnCanvas(p, children)) return;
  devWarn(
    `on-canvas:${id}`,
    inPlayer
      ? `"${id}" has a blend, a mask, a vignette or grain; this browser has no HTML-in-Canvas (Chrome's CanvasDrawElement feature), so it shows without them (the export draws them)`
      : `"${id}" has a blend, a mask, a vignette or grain, which an overlay inside a nested sequence is drawn without`,
  );
}

/**
 * Whether two renders of an overlay would produce the same DOM. Placements
 * are new objects on every resolve, so compare what matters: timing, the
 * parsed props (referentially stable while untouched), children, the
 * element-relative frame, the transition progress, the text and the
 * composition box.
 */
export function sameElement(a: ElementCellProps, b: ElementCellProps): boolean {
  const p = a.item.placement,
    q = b.item.placement;
  // The resolver hands back the same Placement object when nothing about it changed.
  if (
    p !== q &&
    (p.id !== q.id ||
      p.kind !== q.kind ||
      startTicks(p) !== startTicks(q) ||
      endTicks(p) !== endTicks(q) ||
      p.props !== q.props ||
      p.interior !== q.interior ||
      // The words of a kind whose content is words (a title) are on its placement.
      p.text !== q.text ||
      p.runs !== q.runs)
  )
    return false;
  if (a.interior !== b.interior || a.scope !== b.scope || Boolean(a.onCanvas) !== Boolean(b.onCanvas)) return false;
  if (
    a.item.children.length !== b.item.children.length ||
    a.item.children.some(
      (c, i) =>
        c !== b.item.children[i] &&
        (c.props !== b.item.children[i]!.props || startTicks(c) !== startTicks(b.item.children[i]!)),
    )
  )
    return false;
  const ca = a.state.composition,
    cb = b.state.composition;
  if (ca.width !== cb.width || ca.height !== cb.height || ca.rate.num !== cb.rate.num || ca.rate.den !== cb.rate.den)
    return false;
  if (
    a.exact || b.exact
      ? secondsSinceStart(p, a.time) !== secondsSinceStart(q, b.time)
      : frameIndex(secondsSinceStart(p, a.time), ca.rate) !== frameIndex(secondsSinceStart(q, b.time), cb.rate)
  )
    return false;
  // A camera moves an overlay that has no keys of its own, at times its own frame does not change.
  if (!sameMatrix(trackCamera(a.state, p.track, a.time), trackCamera(b.state, q.track, b.time))) return false;
  // What it follows carries it at times its own frame does not change, and an edit to that element moves it too.
  if (a.space.isRoot !== b.space.isRoot || !sameMatrix(a.space.matrix, b.space.matrix)) return false;
  if (a.space.frame.width !== b.space.frame.width || a.space.frame.height !== b.space.frame.height) return false;
  return (a.item.transition?.progress ?? -1) === (b.item.transition?.progress ?? -1);
}

function sameMatrix(m: Matrix2D | null, n: Matrix2D | null): boolean {
  if (m === n) return true;
  if (!m || !n) return false;
  return m.a === n.a && m.b === n.b && m.c === n.c && m.d === n.d && m.e === n.e && m.f === n.f;
}

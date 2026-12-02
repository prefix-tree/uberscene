import { KeyRound } from "lucide-react";
import { type PointerEvent as ReactPointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";

import { useEdit, useEditor, useSelection } from "@uberscene/editor";
import { secondsToTicks } from "@uberscene/kit/schema";
import { useCompositionTime } from "@uberscene/player";
import { overlayPlacement } from "@uberscene/player/engine";
import { type ActionResult, endTicks, startTicks } from "@uberscene/sdk";

import {
  compositionPoint,
  contentRect,
  cornersOf,
  dragEdit,
  type Gesture,
  gripsOf,
  movedBox,
  type Now,
  type Placed,
  type Point,
  previewMatrix,
  type Rect,
  rotateDrag,
  scaleDrag,
  takesHandles,
  valuesNow,
  type Write,
} from "./handles-math";
import { useAutoKey } from "./use-auto-key";
import { Toggle } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";

/** The screen pixels a pointer must travel before a press becomes a drag rather than a click. */
const SLOP = 3;
/** How far above the box, in screen pixels, the rotate grip sits. */
const ROTATE_REACH = 24;

type Grip = "move" | "scale" | "rotate";

interface Drag {
  readonly grip: Grip;
  readonly pointerId: number;
  readonly id: string;
  /** The composition time the drag started at: its keys go there. */
  readonly time: number;
  /** Where the element was drawn, and its values, when the drag started. */
  readonly placed: Placed;
  readonly now: Now;
  readonly from: Point;
  readonly to: Point;
  readonly client: Point;
  readonly moved: boolean;
  readonly shift: boolean;
}

/** What a drag writes, and how the frame previews it. */
function outcome(d: Drag): { writes: Write[]; gesture: Gesture } {
  const { placed, now } = d;
  if (d.grip === "move") {
    const to = movedBox(placed, now.box, d.to.x - d.from.x, d.to.y - d.from.y);
    return {
      writes: [
        { path: "box.x", from: now.box.x, to: to.x },
        { path: "box.y", from: now.box.y, to: to.y },
      ],
      gesture: { kind: "move", from: now.box, to },
    };
  }
  if (d.grip === "scale") {
    const to = scaleDrag(placed, now.anchor, now.scale, d.from, d.to, d.shift);
    return {
      writes: [
        { path: "transform.scale.x", from: now.scale.x, to: to.x },
        { path: "transform.scale.y", from: now.scale.y, to: to.y },
      ],
      gesture: { kind: "scale", from: now.scale, to },
    };
  }
  const to = rotateDrag(placed, now.anchor, now.rotation, d.from, d.to, d.shift);
  return {
    writes: [{ path: "transform.rotation", from: now.rotation, to }],
    gesture: { kind: "rotate", by: to - now.rotation, scale: now.scale },
  };
}

/**
 * The upright boxes the text inside the overlay node `node` is laid out in on the page, in composition pixels: what a
 * title draws, which can be much smaller than its box. Empty for an element without text (a shape fills its box).
 */
function textBoxes(node: Element, layer: DOMRect, compositionWidth: number): Rect[] {
  const scale = layer.width / compositionWidth || 1;
  const out: Rect[] = [];
  const walker = node.ownerDocument.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const range = node.ownerDocument.createRange();
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (!text.textContent?.trim()) continue;
    range.selectNodeContents(text);
    for (const r of range.getClientRects())
      out.push({
        x: (r.left - layer.left) / scale,
        y: (r.top - layer.top) / scale,
        w: r.width / scale,
        h: r.height / scale,
      });
  }
  return out;
}

const sameRect = (a: Rect | undefined, b: Rect | undefined): boolean =>
  a === b ||
  (a !== undefined &&
    b !== undefined &&
    Math.abs(a.x - b.x) < 0.01 &&
    Math.abs(a.y - b.y) < 0.01 &&
    Math.abs(a.w - b.w) < 0.01 &&
    Math.abs(a.h - b.h) < 0.01);

const fail = (r: ActionResult | null): string | null =>
  r && !r.ok ? (r.errors?.map((e) => e.message).join("; ") ?? "Refused") : null;

/**
 * A frame over the selected overlay on the picture, where it is drawn (turned, scaled, under the camera and what it
 * follows), around what it draws: a title's words, not the box they sit in. Drag inside it to move it (`box`), a corner to scale it (Shift: one axis), the grip above it to turn it
 * (Shift: by 15°). The frame shows the result while dragging; letting go makes one undoable edit. With auto-key on, or
 * on a value that already has keys, the edit is a key at the playhead. A grip that would write a locked or bound value
 * is not shown. Lay it over the preview, in the same box: a click that is not a drag still selects what is under it.
 * It is clipped to the picture, so a box larger than the frame never covers the controls around it.
 */
export function Handles({ className }: { className?: string }) {
  const { state } = useEditor();
  const [selected] = useSelection();
  const edit = useEdit();
  const time = useCompositionTime();
  const [autoKey] = useAutoKey();
  const layer = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<Drag | null>(null);
  // The last refusal, with the element it was about: shown while that element stays selected.
  const [error, setError] = useState<{ readonly id: string; readonly message: string } | null>(null);

  useEffect(() => {
    const el = layer.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => setWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Escape lets go of a drag without an edit.
  useEffect(() => {
    if (!drag) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrag(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drag]);

  const item = selected ? state.items.get(selected) : undefined;
  const at = secondsToTicks(time);
  const shown = item && takesHandles(item.kind) && at >= startTicks(item) && at < endTicks(item) ? item : undefined;
  const placed = shown ? overlayPlacement(state, shown.id, time) : undefined;
  const grips = shown ? gripsOf(state, shown.id) : undefined;

  // What the element draws, in its own pixels: the frame hugs it rather than its box when it is smaller (a title's
  // words in a box as large as the frame). Measured from the page after each render; set only when it changes.
  const [content, setContent] = useState<{ readonly id: string; readonly rect: Rect } | null>(null);
  useLayoutEffect(() => {
    const el = layer.current;
    const node =
      shown && placed && el
        ? el.parentElement?.querySelector(`[data-editor-preview] [data-el="${CSS.escape(shown.id)}"]`)
        : null;
    const rect =
      node && placed
        ? contentRect(textBoxes(node, el!.getBoundingClientRect(), state.composition.width), placed.matrix)
        : null;
    const next = shown && rect ? { id: shown.id, rect } : null;
    setContent((prev) => (prev?.id === next?.id && sameRect(prev?.rect, next?.rect) ? prev : next));
  });

  const pointAt = (clientX: number, clientY: number): Point => {
    const r = layer.current!.getBoundingClientRect();
    return compositionPoint(clientX, clientY, r, state.composition.width);
  };

  const press = (grip: Grip) => (e: ReactPointerEvent<SVGElement>) => {
    if (!shown || !placed || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const from = pointAt(e.clientX, e.clientY);
    setError(null);
    setDrag({
      grip,
      pointerId: e.pointerId,
      id: shown.id,
      time,
      placed,
      now: valuesNow(state, shown.id, time, placed),
      from,
      to: from,
      client: { x: e.clientX, y: e.clientY },
      moved: false,
      shift: e.shiftKey,
    });
  };

  const move = (e: ReactPointerEvent<SVGElement>) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const moved = drag.moved || Math.hypot(e.clientX - drag.client.x, e.clientY - drag.client.y) >= SLOP;
    setDrag({ ...drag, to: pointAt(e.clientX, e.clientY), moved, shift: e.shiftKey });
  };

  const release = (e: ReactPointerEvent<SVGElement>) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    setDrag(null);
    if (!drag.moved) {
      // A press without a drag is a click on the picture: the preview selects what is under it.
      if (drag.grip === "move")
        layer.current?.parentElement
          ?.querySelector("[data-editor-preview]")
          ?.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: e.clientX, clientY: e.clientY }));
      return;
    }
    const done = { ...drag, to: pointAt(e.clientX, e.clientY), shift: e.shiftKey };
    const input = dragEdit(state, done.id, done.time, outcome(done).writes, autoKey);
    const message = input ? fail(edit.execute(input)) : null;
    setError(message ? { id: done.id, message } : null);
  };

  const live = drag && shown && drag.id === shown.id ? drag : null;
  const view = live ? live.placed : placed;
  const s = width / state.composition.width;
  const drawn = content && content.id === shown?.id ? content.rect : undefined;
  // The frame goes through the same matrix as the element (and, while dragging, the same change to it): the content's
  // rectangle in the element's own pixels, or its whole box when nothing smaller was measured.
  const corners =
    view &&
    cornersOf(view, live?.moved ? previewMatrix(view, live.now.anchor, outcome(live).gesture) : view.matrix, drawn).map(
      (p) => ({ x: p.x * s, y: p.y * s }),
    );

  let rotateAt: Point | undefined;
  let topMid: Point | undefined;
  if (corners) {
    const [a, b, c] = corners as [Point, Point, Point, Point];
    topMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const centre = { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 };
    const up = { x: topMid.x - centre.x, y: topMid.y - centre.y };
    const len = Math.hypot(up.x, up.y);
    const dir = len > 1e-6 ? { x: up.x / len, y: up.y / len } : { x: 0, y: -1 };
    rotateAt = { x: topMid.x + dir.x * ROTATE_REACH, y: topMid.y + dir.y * ROTATE_REACH };
    // The layer is clipped to the picture, so a grip that would sit outside it (a box at the frame's top) goes inside.
    const height = width * (state.composition.height / state.composition.width);
    if (rotateAt.x < 0 || rotateAt.y < 0 || rotateAt.x > width || rotateAt.y > height)
      rotateAt = { x: topMid.x - dir.x * ROTATE_REACH, y: topMid.y - dir.y * ROTATE_REACH };
  }

  return (
    <div
      ref={layer}
      className={cn("pointer-events-none absolute z-10 overflow-hidden", className)}
      data-editor-handles={shown?.id ?? ""}
      data-dragging={live?.moved ? live.grip : undefined}
    >
      {corners && grips && width > 0 && (
        <svg
          className="absolute inset-0 size-full overflow-visible"
          onPointerMove={move}
          onPointerUp={release}
          onPointerCancel={() => setDrag(null)}
          aria-hidden="true"
        >
          <polygon
            points={corners.map((p) => `${p.x},${p.y}`).join(" ")}
            className={cn("fill-transparent stroke-sky-400", grips.move && "cursor-move")}
            strokeWidth={1.5}
            style={{ pointerEvents: grips.move ? "all" : "none" }}
            data-editor-grip="move"
            onPointerDown={grips.move ? press("move") : undefined}
          />
          {grips.rotate && rotateAt && topMid && (
            <>
              <line
                x1={topMid.x}
                y1={topMid.y}
                x2={rotateAt.x}
                y2={rotateAt.y}
                className="stroke-sky-400"
                strokeWidth={1.5}
              />
              <circle
                cx={rotateAt.x}
                cy={rotateAt.y}
                r={5}
                className="cursor-grab fill-white stroke-sky-500"
                strokeWidth={1.5}
                style={{ pointerEvents: "all" }}
                data-editor-grip="rotate"
                onPointerDown={press("rotate")}
              />
            </>
          )}
          {grips.scale &&
            corners.map((p, i) => (
              <rect
                // biome-ignore lint/suspicious/noArrayIndexKey: the four corners are fixed, in order.
                key={i}
                x={p.x - 4.5}
                y={p.y - 4.5}
                width={9}
                height={9}
                className={cn("fill-white stroke-sky-500", i % 2 === 0 ? "cursor-nwse-resize" : "cursor-nesw-resize")}
                strokeWidth={1.5}
                style={{ pointerEvents: "all" }}
                data-editor-grip={`scale-${i}`}
                onPointerDown={press("scale")}
              />
            ))}
        </svg>
      )}
      {error && error.id === selected && (
        <p role="alert" className="absolute bottom-1 left-1 rounded bg-destructive px-1.5 py-0.5 text-xs text-white">
          {error.message}
        </p>
      )}
    </div>
  );
}

/**
 * Auto-key, on or off: on, a drag on the picture writes a key at the playhead instead of a constant. The editor's K
 * key turns it too. A value that already has keys is keyed either way.
 */
export function AutoKeyToggle({ className }: { className?: string }) {
  const [on, set] = useAutoKey();
  return (
    <Toggle
      size="sm"
      variant="outline"
      pressed={on}
      onPressedChange={set}
      className={className}
      title="Auto-key (K): a drag on the picture writes a key at the playhead"
      data-editor-autokey=""
    >
      <KeyRound /> Auto-key
    </Toggle>
  );
}

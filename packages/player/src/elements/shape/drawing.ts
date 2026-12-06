import { round3, type ShapeProps } from "@uberscene/kit/schema";
import { secondsSinceStart } from "@uberscene/sdk/resolver";

import { keyframedValue } from "../../model/keyframes";
import { type OverlayLayout, overlayLayout } from "../../overlays/layout";
import { overlaySize } from "../../overlays/size";
import { type PreparedSvg, prepareSvg } from "../../overlays/svg";
import { shapeLength } from "../../overlays/svg-length";
import type { ElementPropsOf } from "../dom-drawing";

/**
 * A `<Shape>` as SVG markup, drawn through `prepareSvg` like any SVG so the
 * preview and the export agree: geometry, solid or gradient fill and stroke,
 * dashes, caps and joins, per-corner radii and drop shadows.
 */

type Stroke = NonNullable<ShapeProps["stroke"]>;
type Gradient = NonNullable<Stroke["gradient"]>;
type Shadow = NonNullable<ShapeProps["shadow"]>;
type Radii = NonNullable<ShapeProps["cornerRadii"]>;

interface ShapeMarkup {
  readonly markup: string;
  readonly size: { readonly width: number; readonly height: number };
  /** Pixels the stroke and shadows reach past the box on any side. */
  readonly bleed: number;
  readonly warnings: readonly string[];
}

/**
 * A shape's props at its time: its size, colours, outline and points as their keys and generators put them (the
 * constants written there stand when none are), everything else as written.
 */
function shapeProps(p: ElementPropsOf<"shape">): ShapeProps {
  const props = p.placement.props;
  const rel = secondsSinceStart(p.placement, p.time);
  const at = <T>(property: string, written: T): T => keyframedValue(p.children, property, rel, written);
  const stroke = props.stroke;
  return {
    ...props,
    width: at("shape.width", props.width),
    height: at("shape.height", props.height),
    // A fill written as an object (a gradient, or none) takes no keys.
    fill: props.fill === undefined || typeof props.fill === "string" ? at("shape.fill", props.fill) : props.fill,
    // A closed shape's points move as an outline: the side back to the first point may gain points too.
    points: keyframedValue(p.children, "shape.points", rel, props.points, props),
    stroke: stroke && {
      ...stroke,
      color: at("shape.stroke.color", stroke.color),
      thickness: Math.max(0, at("shape.stroke.thickness", stroke.thickness)),
      dashOffset: at("shape.stroke.dashOffset", stroke.dashOffset),
      trim: stroke.trim && {
        start: at("shape.stroke.trim.start", stroke.trim.start),
        end: at("shape.stroke.trim.end", stroke.trim.end),
        offset: at("shape.stroke.trim.offset", stroke.trim.offset),
      },
    },
  };
}

function shapeMarkup(props: ShapeProps, size: { width: number; height: number }): ShapeMarkup {
  const { width: w, height: h } = size;
  const warnings: string[] = [];
  const defs: string[] = [];
  const attrs: Record<string, string> = {};

  const fill = props.fill;
  if (typeof fill === "string") attrs.fill = fill;
  else if (!fill) attrs.fill = "#ffffff";
  else if (fill.type === "none") attrs.fill = "none";
  else if (fill.type === "gradient" && fill.gradient) {
    defs.push(gradient("fill", fill.gradient, warnings));
    attrs.fill = "url(#fill)";
  } else attrs.fill = fill.color ?? "#ffffff";
  if (typeof fill === "object" && fill?.opacity !== undefined) attrs["fill-opacity"] = num(fill.opacity);

  const stroke = props.stroke;
  if (stroke) {
    if (stroke.gradient) {
      defs.push(gradient("stroke", stroke.gradient, warnings));
      attrs.stroke = "url(#stroke)";
    } else attrs.stroke = stroke.color;
    attrs["stroke-width"] = num(stroke.thickness);
    if (stroke.opacity !== undefined) attrs["stroke-opacity"] = num(stroke.opacity);
    if (stroke.dashArray?.length) attrs["stroke-dasharray"] = stroke.dashArray.map(num).join(" ");
    if (stroke.dashOffset !== undefined) attrs["stroke-dashoffset"] = num(stroke.dashOffset);
    if (stroke.lineCap) attrs["stroke-linecap"] = stroke.lineCap;
    if (stroke.lineJoin) attrs["stroke-linejoin"] = stroke.lineJoin;
  }

  const shadows = props.shadows ?? (props.shadow ? [props.shadow] : []);
  const outer = shadows.filter((s) => !s.inset);
  if (outer.length < shadows.length) warnings.push("inset shadows are not drawn");
  const strokeReach = stroke ? stroke.thickness / 2 + 1 : 0;
  const shadowReach = outer.reduce(
    (m, s) =>
      Math.max(m, Math.max(Math.abs(s.x ?? 0), Math.abs(s.y ?? 0)) + (s.blur ?? 0) * 1.5 + Math.max(0, s.spread ?? 0)),
    0,
  );
  const bleed = Math.ceil(Math.max(strokeReach, shadowReach + strokeReach));
  if (outer.length > 0) {
    defs.push(shadowFilter(outer, { x: -bleed, y: -bleed, w: w + 2 * bleed, h: h + 2 * bleed }));
    attrs.filter = "url(#shadow)";
  }

  const body = geometry(props.type, w, h, props, attrs);
  const out = `<svg xmlns="http://www.w3.org/2000/svg" width="${num(w)}" height="${num(h)}" viewBox="0 0 ${num(w)} ${num(h)}">${defs.length ? `<defs>${defs.join("")}</defs>` : ""}${body}</svg>`;
  return { markup: out, size, bleed, warnings };
}

export interface ShapeDrawing {
  readonly layout: OverlayLayout;
  readonly prepared: PreparedSvg;
  readonly bleed: number;
}

/** How a `<Shape>` element draws at its time: its layout, and the markup with entrance drawing applied. */
export function shapeDrawing(p: ElementPropsOf<"shape">, tokens?: Readonly<Record<string, string>>): ShapeDrawing {
  const props = shapeProps(p);
  const { size } = overlaySize(p.state, p.placement, p.children, secondsSinceStart(p.placement, p.time));
  const layout = overlayLayout(p, size, "none", true);
  const shape = shapeMarkup(props, size);
  const prepared = prepareSvg(shape.markup, {
    box: { width: layout.rect.w, height: layout.rect.h },
    // The markup's viewBox is the box itself, so this changes nothing but where Chrome paints the root on whole
    // pixels: a box 290.333 high gets a root 290 high, and `meet` would shrink the shape across as well, leaving
    // its left and right columns part see-through. The shape fills the root it gets.
    preserveAspectRatio: "none",
    idPrefix: p.placement.id,
    draw: layout.draw,
    bleed: shape.bleed,
    tokens,
  });
  return {
    layout,
    prepared: shape.warnings.length ? { ...prepared, warnings: [...shape.warnings, ...prepared.warnings] } : prepared,
    bleed: shape.bleed,
  };
}

function geometry(
  shape: ShapeProps["type"],
  w: number,
  h: number,
  props: ShapeProps,
  a: Record<string, string>,
): string {
  const el = (name: string, own: Record<string, string | number>): string => {
    const all = {
      ...Object.fromEntries(Object.entries(own).map(([k, v]) => [k, typeof v === "number" ? num(v) : v])),
      ...a,
    };
    const trim = props.stroke?.trim;
    if (trim && all.stroke && all.stroke !== "none") trimOutline(name, all, trim);
    return `<${name}${Object.entries(all)
      .map(([k, v]) => ` ${k}="${escapeXml(v)}"`)
      .join("")}/>`;
  };
  const pts = (list: readonly (readonly [number, number])[]): string =>
    list.map(([x, y]) => `${num(x)},${num(y)}`).join(" ");
  switch (shape) {
    case "circle":
      return el("circle", { cx: w / 2, cy: h / 2, r: Math.min(w, h) / 2 });
    case "ellipse":
      return el("ellipse", { cx: w / 2, cy: h / 2, rx: w / 2, ry: h / 2 });
    case "triangle":
      return el("polygon", {
        points: pts([
          [w / 2, 0],
          [w, h],
          [0, h],
        ]),
      });
    case "line": {
      if (!a.stroke || a.stroke === "none") {
        a.stroke = a.fill ?? "#ffffff";
        a["stroke-width"] ??= "4";
      }
      return el("line", { x1: 0, y1: h / 2, x2: w, y2: h / 2 });
    }
    case "arrow": {
      const head = Math.min(h, w * 0.3);
      return el("polygon", {
        points: pts([
          [0, h * 0.35],
          [w - head, h * 0.35],
          [w - head, 0],
          [w, h / 2],
          [w - head, h],
          [w - head, h * 0.65],
          [0, h * 0.65],
        ]),
      });
    }
    case "polygon": {
      const list = props.points ?? [];
      // With a handle anywhere it is a closed curved path; with none, the polygon it always was.
      if (props.closed === false || list.some(curved))
        return el("path", { d: bezierD(list, w, h, props.closed ?? true) });
      return el("polygon", { points: pts(list.map((q) => [q.x * w, q.y * h] as const)) });
    }
    case "star": {
      const n = props.starPoints ?? 5,
        inner = props.innerRadius ?? 0.5;
      const R = Math.min(w, h) / 2;
      const list: [number, number][] = [];
      for (let i = 0; i < n * 2; i++) {
        const rad = i % 2 === 0 ? R : R * inner;
        const angle = -Math.PI / 2 + (i * Math.PI) / n;
        list.push([w / 2 + rad * Math.cos(angle), h / 2 + rad * Math.sin(angle)]);
      }
      return el("polygon", { points: pts(list) });
    }
    case "path":
      return el("path", { d: bezierD(props.points ?? [], w, h, props.closed ?? false) });
    default: {
      const radii = props.cornerRadii;
      if (radii) return el("path", { d: roundedRect(w, h, radii) });
      const r = props.cornerRadius ?? 0;
      return el("rect", { x: 0, y: 0, width: w, height: h, ...(r > 0 ? { rx: r, ry: r } : {}) });
    }
  }
}

type Trim = NonNullable<Stroke["trim"]>;

/**
 * Draws the part of the outline from `start` to `end` (fractions of it, either way round), moved round by `offset`
 * turns: one dash of that length, and a part moved past the end carries on from the first point.
 * The length is measured here, as the `draw` entrance does it, because the export's renderer ignores `pathLength`.
 */
function trimOutline(name: string, attrs: Record<string, string>, trim: Trim): void {
  const start = clamp01(trim.start ?? 0),
    end = clamp01(trim.end ?? 1);
  const part = Math.abs(end - start);
  if (part >= 1 - 1e-9) return;
  const length = shapeLength(name, attrs);
  if (length === null || length <= 0) return;
  // Nothing to draw: no stroke at all, so a round or square cap does not leave a dot.
  if (part * length < 1e-3) {
    attrs.stroke = "none";
    return;
  }
  const from = Math.min(start, end) + (trim.offset ?? 0);
  const turn = from - Math.floor(from);
  // A part that runs past the end repeats once per outline, so its rest starts again at the first point. One that
  // does not gets a gap longer than the outline: the next dash would begin right at an open path's end, and its cap
  // would leave a dot there.
  const wraps = turn + part > 1 + 1e-9;
  attrs["stroke-dasharray"] = `${num(part * length)} ${num((wraps ? 1 - part : 1) * length)}`;
  attrs["stroke-dashoffset"] = num(-turn * length);
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

type PathPoint = NonNullable<ShapeProps["points"]>[number];

function curved(q: PathPoint): boolean {
  return q.handleIn !== undefined || q.handleOut !== undefined;
}

/**
 * A path through `points` (fractions of a `w` by `h` box): a straight line into a point where neither end has a
 * handle, a cubic curve where either has one (a missing handle is its point, as a drawn mask reads it), and back to
 * the first point when `closed`.
 */
function bezierD(points: readonly PathPoint[], w: number, h: number, closed: boolean): string {
  const first = points[0];
  if (!first) return "";
  const xy = (v: { x: number; y: number }): string => `${num(v.x * w)} ${num(v.y * h)}`;
  const parts = [`M${xy(first)}`];
  const segment = (a: PathPoint, b: PathPoint): string =>
    a.handleOut || b.handleIn ? `C${xy(a.handleOut ?? a)} ${xy(b.handleIn ?? b)} ${xy(b)}` : `L${xy(b)}`;
  for (let i = 1; i < points.length; i++) parts.push(segment(points[i - 1]!, points[i]!));
  if (closed && points.length > 1) {
    const last = points[points.length - 1]!;
    // A straight closing side is the `Z` alone; a curved one is drawn, then closed.
    if (last.handleOut || first.handleIn) parts.push(segment(last, first));
    parts.push("Z");
  }
  return parts.join(" ");
}

/** A rectangle with its own radius at each corner, each clamped to half the shorter side. */
function roundedRect(w: number, h: number, r: Radii): string {
  const c = (v: number): number => Math.max(0, Math.min(v, w / 2, h / 2));
  const tl = c(r.topLeft),
    tr = c(r.topRight),
    br = c(r.bottomRight),
    bl = c(r.bottomLeft);
  return [
    `M${num(tl)} 0`,
    `H${num(w - tr)}`,
    tr ? `A${num(tr)} ${num(tr)} 0 0 1 ${num(w)} ${num(tr)}` : "",
    `V${num(h - br)}`,
    br ? `A${num(br)} ${num(br)} 0 0 1 ${num(w - br)} ${num(h)}` : "",
    `H${num(bl)}`,
    bl ? `A${num(bl)} ${num(bl)} 0 0 1 0 ${num(h - bl)}` : "",
    `V${num(tl)}`,
    tl ? `A${num(tl)} ${num(tl)} 0 0 1 ${num(tl)} 0` : "",
    "Z",
  ]
    .filter(Boolean)
    .join(" ");
}

/** CSS angles: 0 points up, 90 right; the default, 180, runs top to bottom. */
function gradient(id: string, g: Gradient, warnings: string[]): string {
  const stops = [...g.stops]
    .sort((a, b) => a.offset - b.offset)
    .map(
      (s) =>
        `<stop offset="${num(s.offset)}" stop-color="${escapeXml(s.color)}"${s.opacity !== undefined ? ` stop-opacity="${num(s.opacity)}"` : ""}/>`,
    )
    .join("");
  if (g.type === "radial") {
    const c = g.center ?? { x: 0.5, y: 0.5 };
    return `<radialGradient id="${id}" cx="${num(c.x)}" cy="${num(c.y)}" r="0.5">${stops}</radialGradient>`;
  }
  if (g.type === "conic") warnings.push("conic gradients are drawn as linear ones on shapes");
  const rad = (((g.angle ?? 180) % 360) * Math.PI) / 180;
  const dx = Math.sin(rad),
    dy = -Math.cos(rad);
  return `<linearGradient id="${id}" x1="${num(0.5 - dx / 2)}" y1="${num(0.5 - dy / 2)}" x2="${num(0.5 + dx / 2)}" y2="${num(0.5 + dy / 2)}">${stops}</linearGradient>`;
}

/** Drop shadows under the shape, as SVG filter primitives. */
function shadowFilter(shadows: readonly Shadow[], region: { x: number; y: number; w: number; h: number }): string {
  const parts: string[] = [];
  const merged: string[] = [];
  shadows.forEach((s, i) => {
    const src = (s.spread ?? 0) > 0 ? `spread${i}` : "SourceAlpha";
    if ((s.spread ?? 0) > 0)
      parts.push(
        `<feMorphology in="SourceAlpha" operator="dilate" radius="${num(s.spread ?? 0)}" result="spread${i}"/>`,
      );
    parts.push(
      `<feGaussianBlur in="${src}" stdDeviation="${num((s.blur ?? 0) / 2)}" result="blur${i}"/>`,
      `<feOffset in="blur${i}" dx="${num(s.x ?? 0)}" dy="${num(s.y ?? 0)}" result="offset${i}"/>`,
      `<feFlood flood-color="${escapeXml(s.color)}" result="colour${i}"/>`,
      `<feComposite in="colour${i}" in2="offset${i}" operator="in" result="shadow${i}"/>`,
    );
    merged.push(`<feMergeNode in="shadow${i}"/>`);
  });
  return `<filter id="shadow" filterUnits="userSpaceOnUse" x="${num(region.x)}" y="${num(region.y)}" width="${num(region.w)}" height="${num(region.h)}" color-interpolation-filters="sRGB">${parts.join("")}<feMerge>${merged.join("")}<feMergeNode in="SourceGraphic"/></feMerge></filter>`;
}

function escapeXml(v: string): string {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}

function num(v: number): string {
  return String(round3(v));
}

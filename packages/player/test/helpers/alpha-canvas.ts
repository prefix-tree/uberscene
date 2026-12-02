// A 2D canvas that keeps only alpha, for checking what masks let through without a browser. It draws what the painter
// asks of a mask: rectangles, ellipses and polygons (a bezier as its end points) under an axis-aligned transform, a
// clip, `globalAlpha`, and the composite operations a mask uses. A frame drawn on it covers its rectangle fully. A
// blur is not drawn. Pixels are sampled at their centres.
import type { Ctx2D } from "../internal";

type Op = "source-over" | "destination-out" | "destination-in" | "copy";
interface Matrix {
  a: number;
  d: number;
  e: number;
  f: number;
}
interface State {
  m: Matrix;
  alpha: number;
  op: Op;
  clip: Float32Array | null;
}
type Shape = (x: number, y: number) => boolean;

export interface AlphaCanvas {
  readonly width: number;
  readonly height: number;
  /** Alpha 0..1 of each pixel, row by row. */
  readonly data: Float32Array;
  getContext(type: string): Ctx2D | null;
  /** The alpha at pixel (x, y). */
  at(x: number, y: number): number;
}

export function alphaCanvas(width: number, height: number): AlphaCanvas {
  const data = new Float32Array(width * height);
  let s: State = { m: { a: 1, d: 1, e: 0, f: 0 }, alpha: 1, op: "source-over", clip: null };
  const stack: State[] = [];
  let shapes: Shape[] = [];
  let figure: [number, number][] = [];
  const close = () => {
    if (figure.length >= 3) {
      const pts = figure;
      shapes.push((x, y) => inPolygon(pts, x, y));
    }
    figure = [];
  };
  /** A pixel centre in the current transform's local units. */
  const local = (px: number, py: number): [number, number] => [(px + 0.5 - s.m.e) / s.m.a, (py + 0.5 - s.m.f) / s.m.d];
  /** Composites a coverage (0..1 per pixel) under the state's alpha, op and clip. */
  const put = (cover: (px: number, py: number) => number) => {
    for (let py = 0; py < height; py++)
      for (let px = 0; px < width; px++) {
        const i = py * width + px;
        if (s.clip && s.clip[i]! === 0) continue;
        const src = cover(px, py) * s.alpha;
        const dst = data[i]!;
        data[i] =
          s.op === "source-over"
            ? src + dst * (1 - src)
            : s.op === "destination-out"
              ? dst * (1 - src)
              : s.op === "destination-in"
                ? dst * src
                : src;
      }
  };
  const pathCover = () => {
    close();
    const all = shapes;
    return (px: number, py: number) => {
      const [x, y] = local(px, py);
      return all.some((f) => f(x, y)) ? 1 : 0;
    };
  };
  const ctx = {
    canvas: null as unknown,
    fillStyle: "#000",
    filter: "none",
    get globalAlpha() {
      return s.alpha;
    },
    set globalAlpha(v: number) {
      s.alpha = v;
    },
    get globalCompositeOperation() {
      return s.op;
    },
    set globalCompositeOperation(v: string) {
      s.op = v as Op;
    },
    save() {
      stack.push({ ...s, m: { ...s.m } });
    },
    restore() {
      s = stack.pop() ?? s;
    },
    setTransform(a: number, _b: number, _c: number, d: number, e: number, f: number) {
      s.m = { a, d, e, f };
    },
    clearRect() {
      data.fill(0);
    },
    fillRect(x: number, y: number, w: number, h: number) {
      put((px, py) => {
        const [lx, ly] = local(px, py);
        return lx >= x && lx < x + w && ly >= y && ly < y + h ? 1 : 0;
      });
    },
    beginPath() {
      shapes = [];
      figure = [];
    },
    rect(x: number, y: number, w: number, h: number) {
      close();
      shapes.push((lx, ly) => lx >= x && lx < x + w && ly >= y && ly < y + h);
    },
    ellipse(cx: number, cy: number, rx: number, ry: number) {
      close();
      shapes.push((lx, ly) => ((lx - cx) / rx) ** 2 + ((ly - cy) / ry) ** 2 <= 1);
    },
    moveTo(x: number, y: number) {
      close();
      figure.push([x, y]);
    },
    lineTo(x: number, y: number) {
      figure.push([x, y]);
    },
    bezierCurveTo(_a: number, _b: number, _c: number, _d: number, x: number, y: number) {
      figure.push([x, y]);
    },
    closePath() {
      close();
    },
    arcTo() {},
    fill() {
      put(pathCover());
    },
    clip() {
      const cover = pathCover();
      const next = new Float32Array(width * height);
      for (let py = 0; py < height; py++)
        for (let px = 0; px < width; px++) {
          const i = py * width + px;
          next[i] = (s.clip ? s.clip[i]! : 1) * cover(px, py);
        }
      s.clip = next;
    },
    drawImage(image: unknown, ...args: number[]) {
      const other = image as Partial<AlphaCanvas>;
      if (other.data && other.width === width && other.height === height && args.length <= 2) {
        // Another alpha canvas of the frame's size, at no transform.
        const src = other.data;
        put((px, py) => src[py * width + px]!);
        return;
      }
      // A picture: covers its rectangle.
      const [x = 0, y = 0, w = width, h = height] = args.length >= 8 ? args.slice(4) : args;
      put((px, py) => {
        const [lx, ly] = local(px, py);
        return lx >= x && lx < x + w && ly >= y && ly < y + h ? 1 : 0;
      });
    },
  };
  const canvas: AlphaCanvas = {
    width,
    height,
    data,
    getContext: (type) => (type === "2d" ? (ctx as unknown as Ctx2D) : null),
    at: (x, y) => data[y * width + x]!,
  };
  ctx.canvas = canvas;
  return canvas;
}

function inPolygon(pts: readonly [number, number][], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]!,
      [xj, yj] = pts[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

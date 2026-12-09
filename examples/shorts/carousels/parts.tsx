// What the carousels share: the 4:5 page, its type, and the pieces a slide is built from. A carousel is one
// composition whose `<Slides>` holds a `<Slide>` a page, each a second of the video; `export.ts` takes a still in the
// middle of each.
//
// Pictures are clips (so the frames are the footage, and move when an edit moves), placed with `boxClip`. Everything
// else is drawn here: the page's chrome and words in `Page`, the parts of the picture it points at in `Callout`.
import type { CSSProperties, ReactNode } from "react";

import { fontFamily, googleFont, useSlide } from "@uberscene/kit";

export const PAGE = { width: 1080, height: 1350 };
/** The margin nothing but a picture crosses. */
export const MARGIN = 72;
export const INK = "#0a0a0b";
export const PAPER = "#f2f0ea";
export const SOFT = "rgba(242, 240, 234, 0.62)";
export const ACCENT = "#d9ff3f";

export const serif = googleFont("Cormorant Garamond", { weights: [500, 600] });
export const sans = googleFont("Outfit", { weights: [300, 400, 600, 800] });
export const SERIF = fontFamily(serif, "serif");
export const SANS = fontFamily(sans, "sans-serif");
export const MONO = `"JetBrains Mono", ui-monospace, monospace`;

/** A box on the page: where it is and how big. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What a picture measures once the player fits it to the page: 16:9 by the page's width, 9:16 by its height. */
export const WIDE = { width: PAGE.width, height: (PAGE.width * 9) / 16 };
export const TALL = { width: (PAGE.height * 9) / 16, height: PAGE.height };

/** A clip's `box` and `transform` that put a picture of the given fitted size into a box, its corners rounded. */
export function boxClip(box: Box, fitted: { width: number; height: number }, radius = 18) {
  const scale = box.width / fitted.width;
  return {
    box: { x: box.x + box.width / 2, y: box.y + box.height / 2, origin: "center" },
    transform: { scale, borderRadius: radius / scale },
  } as const;
}

/** The box of a 16:9 picture `width` wide, its top-left at `x`, `y`. */
export const wideBox = (x: number, y: number, width: number): Box => ({ x, y, width, height: (width * 9) / 16 });
/** The box of a 9:16 picture `height` tall, its top-left at `x`, `y`. */
export const tallBox = (x: number, y: number, height: number): Box => ({ x, y, width: (height * 9) / 16, height });

const abs = (box: Partial<Box>): CSSProperties => ({
  position: "absolute",
  left: box.x,
  top: box.y,
  width: box.width,
  height: box.height,
});

/**
 * A slide's words and chrome: its number and the post's name along the top, the headline (`title`, big serif
 * capitals; a word in `*stars*` is lit in the accent), a line of plain words under it (`note`), and "swipe" at the
 * foot of every slide but the last. `children` are drawn over the page, at page coordinates. The number and the
 * count are the slide's own, read from the `<Slide>` the page's layer is in.
 */
export function Page({
  post,
  title,
  titleY = 150,
  titleSize = 88,
  titleWidth = PAGE.width - 2 * MARGIN,
  note,
  noteY,
  noteWidth = PAGE.width - 2 * MARGIN,
  children,
}: {
  post: string;
  title?: string;
  titleY?: number;
  titleSize?: number;
  titleWidth?: number;
  note?: string;
  noteY?: number;
  noteWidth?: number;
  children?: ReactNode;
}) {
  const slide = useSlide();
  const n = slide?.number ?? 1;
  const of = slide?.count ?? 1;
  const last = n === of;
  const chrome: CSSProperties = {
    position: "absolute",
    top: 56,
    fontFamily: MONO,
    fontSize: 22,
    letterSpacing: 2,
    textTransform: "uppercase",
  };
  return (
    <div style={{ position: "absolute", inset: 0, color: PAPER }}>
      <div data-name="number" style={{ ...chrome, left: MARGIN, color: ACCENT }}>
        {String(n).padStart(2, "0")} / {String(of).padStart(2, "0")}
      </div>
      <div data-name="post" style={{ ...chrome, right: MARGIN, color: SOFT }}>
        {post}
      </div>
      {title ? (
        <div
          data-name="title"
          style={{
            ...abs({ x: MARGIN, y: titleY, width: titleWidth }),
            fontFamily: SERIF,
            fontWeight: 500,
            fontSize: titleSize,
            lineHeight: 0.96,
            letterSpacing: 0.5,
            textTransform: "uppercase",
          }}
        >
          <Lit text={title} />
        </div>
      ) : null}
      {note ? (
        <div
          data-name="note"
          style={{
            ...abs({ x: MARGIN, y: noteY ?? PAGE.height - 200, width: noteWidth }),
            fontFamily: SANS,
            fontWeight: 300,
            fontSize: 40,
            lineHeight: 1.25,
            color: PAPER,
          }}
        >
          <Lit text={note} />
        </div>
      ) : null}
      {children}
      {last ? null : (
        <div
          data-name="swipe"
          style={{ ...chrome, top: undefined, bottom: 56, right: MARGIN, color: SOFT, letterSpacing: 3 }}
        >
          swipe →
        </div>
      )}
    </div>
  );
}

/** Text with the words in `*stars*` in the accent. */
export function Lit({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*[^*]+\*)/).map((part, i) =>
        part.startsWith("*") ? (
          <span key={i} style={{ color: ACCENT }}>
            {part.slice(1, -1)}
          </span>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

/** The dark card a picture sits on, so its corners read on the page: drawn under the footage (a `ground` layer). */
export function Frame({ box, radius = 18 }: { box: Box; radius?: number }) {
  return (
    <div
      style={{
        ...abs(box),
        borderRadius: radius,
        background: "#000000",
        boxShadow: "0 0 0 2px rgba(242, 240, 234, 0.14), 0 30px 60px rgba(0, 0, 0, 0.5)",
      }}
    />
  );
}

/** A lime rectangle round a part of the page, with a label on a tab at its top-left. */
export function Outline({ box, label, radius = 10 }: { box: Box; label?: string; radius?: number }) {
  return (
    <>
      <div style={{ ...abs(box), border: `4px solid ${ACCENT}`, borderRadius: radius }} />
      {label ? (
        <div
          style={{
            position: "absolute",
            left: box.x,
            top: box.y - 44,
            padding: "6px 12px",
            borderRadius: 6,
            background: ACCENT,
            color: INK,
            fontFamily: MONO,
            fontWeight: 700,
            fontSize: 22,
            letterSpacing: 1,
          }}
        >
          {label}
        </div>
      ) : null}
    </>
  );
}

/** A label beside the picture with a line to the spot it names: from (`x`, `y`) of the label to `to`. */
export function Callout({
  x,
  y,
  width = 380,
  to,
  title,
  children,
}: {
  x: number;
  y: number;
  width?: number;
  to: { x: number; y: number };
  title: string;
  children?: ReactNode;
}) {
  // The line leaves the label's side nearer the spot, at its first line.
  const fromX = to.x < x ? x - 14 : x + width + 14;
  const fromY = y + 24;
  const length = Math.hypot(to.x - fromX, to.y - fromY);
  const angle = (Math.atan2(to.y - fromY, to.x - fromX) * 180) / Math.PI;
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: fromX,
          top: fromY - 2,
          width: length,
          height: 4,
          background: ACCENT,
          transformOrigin: "0 50%",
          transform: `rotate(${angle}deg)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: to.x - 11,
          top: to.y - 11,
          width: 22,
          height: 22,
          borderRadius: 11,
          background: ACCENT,
          boxShadow: "0 0 0 6px rgba(217, 255, 63, 0.25)",
        }}
      />
      <div style={{ ...abs({ x, y, width }) }}>
        <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 36, lineHeight: 1.15, color: ACCENT }}>{title}</div>
        {children ? (
          <div
            style={{ marginTop: 10, fontFamily: SANS, fontWeight: 300, fontSize: 30, lineHeight: 1.3, color: PAPER }}
          >
            {children}
          </div>
        ) : null}
      </div>
    </>
  );
}

const SYNTAX = {
  panel: "#111318",
  bar: "#1a1d25",
  text: "#d6deeb",
  tag: "#82aaff",
  attr: "#c792ea",
  string: "#ecc48d",
  number: "#f78c6c",
  comment: "#637777",
  lit: "rgba(217, 255, 63, 0.13)",
};

/** One line of source, coloured: JSX tags, attributes, strings, numbers and comments. */
function Code({ line }: { line: string }) {
  if (line.trimStart().startsWith("//")) return <span style={{ color: SYNTAX.comment }}>{line}</span>;
  const parts = line.split(/(<\/?[A-Za-z][\w.]*|[a-zA-Z]+(?==)|"[^"]*"|\b\d+(?:\.\d+)?\b)/);
  return (
    <>
      {parts.map((part, i) => {
        const color = part.startsWith("<")
          ? SYNTAX.tag
          : part.startsWith('"')
            ? SYNTAX.string
            : /^\d/.test(part)
              ? SYNTAX.number
              : /^[a-zA-Z]+$/.test(part) && parts[i + 1]?.startsWith("=")
                ? SYNTAX.attr
                : SYNTAX.text;
        return (
          <span key={i} style={{ color }}>
            {part}
          </span>
        );
      })}
    </>
  );
}

/** An editor window with a file's name in its bar and the lines given, those in `lit` (by index) on a lime band. */
export function CodeCard({
  box,
  file,
  lines,
  lit = [],
  size = 26,
}: {
  box: Box;
  file: string;
  lines: readonly string[];
  lit?: readonly number[];
  size?: number;
}) {
  return (
    <div
      style={{
        ...abs(box),
        borderRadius: 18,
        overflow: "hidden",
        background: SYNTAX.panel,
        boxShadow: "0 0 0 2px rgba(242, 240, 234, 0.1), 0 30px 60px rgba(0, 0, 0, 0.5)",
      }}
    >
      <div
        style={{
          height: 54,
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "0 22px",
          background: SYNTAX.bar,
          fontFamily: MONO,
          fontSize: 20,
          color: SOFT,
        }}
      >
        <span style={{ width: 14, height: 14, borderRadius: 7, background: "#ff5f57" }} />
        <span style={{ width: 14, height: 14, borderRadius: 7, background: "#febc2e" }} />
        <span style={{ width: 14, height: 14, borderRadius: 7, background: "#28c840" }} />
        <span style={{ marginLeft: 14 }}>{file}</span>
      </div>
      <div style={{ padding: "18px 0", fontFamily: MONO, fontSize: size, lineHeight: 1.55 }}>
        {lines.map((line, i) => (
          <div
            key={i}
            style={{
              padding: "0 26px",
              whiteSpace: "pre",
              background: lit.includes(i) ? SYNTAX.lit : "transparent",
              boxShadow: lit.includes(i) ? `inset 5px 0 0 ${ACCENT}` : "none",
            }}
          >
            <Code line={line} />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * A stretch of a phone's 1080x1920 frame, from its `from` to its `to` (in the phone's pixels, top to bottom), drawn
 * into a box on the page `width` wide with its top-left at `x`, `y`. `children` are laid out at the phone's own size.
 */
export interface View {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly from: number;
  readonly to: number;
}

/** A view's scale, from the phone's pixels to the page's. */
export const viewScale = (view: View) => view.width / 1080;
/** A view's box on the page. */
export const viewBox = (view: View): Box => ({
  x: view.x,
  y: view.y,
  width: view.width,
  height: (view.to - view.from) * viewScale(view),
});
/** A box of the phone's frame, on the page. */
export function inView(view: View, box: Box): Box {
  const s = viewScale(view);
  return { x: view.x + box.x * s, y: view.y + (box.y - view.from) * s, width: box.width * s, height: box.height * s };
}

/**
 * Where a `<Nested>` of a 1080x1920 file shows a view of it: the rows from `from` to `to`, in the view's box on the
 * page, its corners rounded as a phone's are.
 */
export function viewPlace(view: View) {
  return {
    box: viewBox(view),
    transform: { crop: { y: view.from / 1920, height: (view.to - view.from) / 1920 }, borderRadius: 18 },
  } as const;
}

/** A view drawn by hand: `children`, laid out at the phone's own size, scaled and cut to the view's box. */
export function Phone({ view, children }: { view: View; children?: ReactNode }) {
  return (
    <div style={{ ...abs(viewBox(view)), overflow: "hidden", borderRadius: 18 }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: 1080,
          height: 1920,
          transform: `scale(${viewScale(view)}) translateY(${-view.from}px)`,
          transformOrigin: "0 0",
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** @jsxRuntime automatic */
/** @jsxImportSource react */

import { type CSSProperties, type ReactNode, useEffect, useState } from "react";

import { fontFamily } from "@uberscene/kit";
import {
  type ScrambleChar,
  scrambleAt,
  secondsToTicks,
  TEXT_ANIMATION_TYPES,
  type TextRun,
  type TitleProps,
  themedRuns,
  titleWords,
} from "@uberscene/kit/schema";
import { lengthSeconds, secondsSinceStart } from "@uberscene/sdk/resolver";

import { devWarn } from "../../warn";
import type { ElementPropsOf } from "../dom-drawing";

type Animation = NonNullable<TitleProps["animation"]>;

const SUPPORTED: ReadonlySet<string> = new Set(TEXT_ANIMATION_TYPES);

/** Text title: the file's text content in its `style`; entrance/exit presets as CSS transforms. */
export function titleContent(p: ElementPropsOf<"title">): ReactNode {
  const { text, props } = p.placement;
  const look = props.style;
  // The words its <Mark>s draw their own way, with theme tokens made the theme's colours.
  const runs = p.placement.runs.length
    ? p.state.theme
      ? themedRuns(p.placement.runs, p.state.theme).runs
      : p.placement.runs
    : NO_RUNS;
  const rel = secondsSinceStart(p.placement, p.time);
  const anim = props.animation;
  const { effect, visibleChars } = animation(anim, rel, lengthSeconds(p.placement), text.length, p.placement.id);
  const { weight, shadow, stroke } = look;
  const inner: CSSProperties = {
    width: "100%",
    height: "100%",
    display: "flex",
    alignItems: look.valign === "top" ? "flex-start" : look.valign === "bottom" ? "flex-end" : "center",
    justifyContent: look.align === "left" ? "flex-start" : look.align === "right" ? "flex-end" : "center",
    textAlign: look.align,
    // Quoted: a family with a word that starts with a digit ("Source Sans 3") is not valid CSS without quotes,
    // and the browser would drop the declaration and set the text in its default face.
    fontFamily: fontFamily(look.font),
    fontSize: look.size,
    fontWeight: typeof weight === "number" ? weight : weight === "normal" ? 400 : 700,
    fontStyle: look.italic ? "italic" : "normal",
    color: look.color,
    lineHeight: look.lineHeight,
    letterSpacing: look.letterSpacing,
    textDecoration: look.decoration !== undefined ? textDecoration(look.decoration) : "none",
    whiteSpace: "pre-wrap",
    ...(look.background ? { background: look.background } : {}),
    ...(shadow ? { textShadow: `${shadow.x ?? 0}px ${shadow.y ?? 0}px ${shadow.blur ?? 0}px ${shadow.color}` } : {}),
    ...(stroke ? { WebkitTextStroke: `${stroke.thickness}px ${stroke.color}` } : {}),
    ...effect,
  };
  const shown = visibleChars === null ? text : text.slice(0, visibleChars);
  // A scramble draws letter by letter until its last letter settles, then as plain text: the settled title is drawn
  // exactly as one without the animation.
  const scramble = anim?.type === "scramble" ? scrambleAt(text, anim, p.placement.id, rel) : null;
  return (
    <div style={inner}>
      {scramble?.some((c) => c.glyph !== null) ? (
        scrambled(scramble, runs, {
          family: fontFamily(look.font),
          size: look.size,
          weight: inner.fontWeight as number,
          italic: look.italic,
          letterSpacing: look.letterSpacing,
        })
      ) : anim?.type === "wordByWord" ? (
        // One flex item for the whole text: the words then flow and wrap inside it as ordinary text does, instead of
        // each word being an item of a line that never wraps, with the spaces between them lost.
        <span>{words(text, rel, anim, lengthSeconds(p.placement), runs)}</span>
      ) : (
        marked(shown, 0, runs)
      )}
    </div>
  );
}

/** A decoration as CSS writes it: `lineThrough` is `line-through`. */
function textDecoration(value: string): string {
  return value === "lineThrough" ? "line-through" : value;
}

function animation(
  anim: Animation | undefined,
  rel: number,
  duration: number,
  chars: number,
  id: string,
): { effect: CSSProperties; visibleChars: number | null } {
  if (!anim || anim.type === "none") return { effect: {}, visibleChars: null };
  let type: string = anim.type;
  if (!SUPPORTED.has(type)) {
    devWarn(`title-anim:${id}:${type}`, `text animation "${type}" on "${id}" is shown as a fade`);
    type = "fade";
  }
  const inP = anim.in > 0 ? Math.min(1, rel / anim.in) : 1;
  const outP = anim.out > 0 ? Math.min(1, Math.max(0, (duration - rel) / anim.out)) : 1;
  const k = Math.min(inP, outP);
  if (type === "typewriter") return { effect: {}, visibleChars: Math.round(chars * inP) };
  if (type === "wordByWord" || type === "scramble") return { effect: {}, visibleChars: null };
  const slide = { slideUp: [0, 40], slideDown: [0, -40], slideLeft: [40, 0], slideRight: [-40, 0] }[type];
  if (slide)
    return {
      effect: { opacity: k, transform: `translate(${slide[0]! * (1 - k)}px, ${slide[1]! * (1 - k)}px)` },
      visibleChars: null,
    };
  if (type === "scale") return { effect: { opacity: k, transform: `scale(${0.6 + 0.4 * k})` }, visibleChars: null };
  return { effect: { opacity: k }, visibleChars: null };
}

const NO_RUNS: readonly TextRun[] = [];

/** How a run's words differ from the title's: its colour, weight, italics and highlight. */
function runStyle(run: TextRun): CSSProperties {
  const w = run.weight;
  return {
    ...(run.color !== undefined ? { color: run.color } : {}),
    ...(w !== undefined ? { fontWeight: typeof w === "number" ? w : w === "normal" ? 400 : 700 } : {}),
    ...(run.italic !== undefined ? { fontStyle: run.italic ? "italic" : "normal" } : {}),
    ...(run.background !== undefined ? { background: run.background } : {}),
  };
}

/**
 * `part`, the stretch of the title's text from character `offset`, cut where a run starts or ends: the plain pieces
 * as text, the marked ones as spans in their run's look. The text alone when no run touches it.
 */
function marked(part: string, offset: number, runs: readonly TextRun[]): ReactNode {
  const end = offset + part.length;
  const touching = runs.filter((r) => r.from < end && r.to > offset);
  if (touching.length === 0) return part;
  const out: ReactNode[] = [];
  let at = offset;
  for (const r of touching) {
    const from = Math.max(r.from, offset);
    const to = Math.min(r.to, end);
    if (from > at) out.push(part.slice(at - offset, from - offset));
    out.push(
      <span key={from} style={runStyle(r)}>
        {part.slice(from - offset, to - offset)}
      </span>,
    );
    at = to;
  }
  if (at < end) out.push(part.slice(at - offset));
  return out;
}

/** The run a character at `offset` of the title's text is in, if any. */
function runAt(offset: number, runs: readonly TextRun[]): TextRun | undefined {
  return runs.find((r) => r.from <= offset && r.to > offset);
}

/** The title's font, as a scramble measures its glyphs and their slots. */
interface ScrambleFont {
  readonly family: string;
  readonly size: number;
  readonly weight: number;
  readonly italic: boolean;
  readonly letterSpacing: number;
}

const measured = new Map<string, Measured>();

/** How a piece of text sets: its advance (without letter spacing) and its ink, from the origin to either side. */
interface Measured {
  readonly advance: number;
  readonly left: number;
  readonly right: number;
}

/** Text whose face was asked for and has loaded (or failed to): measured as it is, never waited for again. */
const asked = new Set<string>();

/**
 * Whether `text` in `font` can be measured now: its face was asked for and has loaded, or there are no faces to wait
 * for. `document.fonts.check` is no test: it says yes for a face no text has asked for yet.
 */
function faceReady(font: string, text: string): boolean {
  if (typeof document === "undefined" || !document.fonts) return true;
  return asked.has(`${font}|${text}`);
}

/**
 * How `text` sets in `font`, measured on a canvas in the page's own fonts; `null` where there is no canvas to measure
 * on. A measure is kept only once the face has loaded: one taken in a fallback face is taken again.
 */
function measure(text: string, font: string, ready: boolean): Measured | null {
  const key = `${font}|${text}`;
  const known = measured.get(key);
  if (known !== undefined) return known;
  // A canvas of its own each time: a canvas keeps the face it first found for a font, the fallback if that was before
  // the font loaded. Measures are kept, so this runs once a glyph.
  const ctx = typeof OffscreenCanvas === "undefined" ? null : new OffscreenCanvas(1, 1).getContext("2d");
  if (!ctx) return null;
  ctx.font = font;
  const m = ctx.measureText(text);
  const out = { advance: m.width, left: m.actualBoundingBoxLeft ?? 0, right: m.actualBoundingBoxRight ?? m.width };
  if (ready) measured.set(key, out);
  return out;
}

/**
 * One unsettled letter: its character hidden, for its width, and its glyph over it, squeezed across to the letter's
 * width when its ink is wider, centred on the letter's ink. A bundled face is fetched only when text first uses it, so
 * until the face has loaded the glyph is fitted in the fallback face and says `data-pending`: a frame waits for it,
 * and it fits itself again once the face is there, so a still and the export fit it as the preview does.
 */
function ScrambleGlyph(p: {
  readonly char: ReactNode;
  readonly letter: string;
  readonly glyph: string;
  readonly font: string;
  readonly letterSpacing: number;
  readonly style: CSSProperties;
}) {
  const [, refit] = useState(0);
  const both = `${p.letter}${p.glyph}`;
  const ready = faceReady(p.font, both);
  useEffect(() => {
    if (ready) return;
    let live = true;
    void document.fonts
      .load(p.font, both)
      .catch(() => undefined)
      .then(() => {
        asked.add(`${p.font}|${both}`);
        if (live) refit((n) => n + 1);
      });
    return () => {
      live = false;
    };
  }, [ready, p.font, both]);
  // The letter's place is its advance; the glyph's ink (which can reach past its own advance) must fit in it.
  const slot = measure(p.letter, p.font, ready);
  const g = measure(p.glyph, p.font, ready);
  const ink = g ? g.left + g.right : 0;
  const squeeze = slot && g && ink > slot.advance ? slot.advance / ink : 1;
  // Squeezed, the glyph's ink is centred on the letter's: its ink centre sits off its box's centre by `off`.
  const off = g && squeeze < 1 ? (g.right - g.left) / 2 - g.advance / 2 : 0;
  return (
    <span style={{ display: "inline-block", position: "relative" }} data-pending={ready ? undefined : ""}>
      <span style={{ visibility: "hidden" }}>{p.char}</span>
      <span
        aria-hidden
        style={{
          position: "absolute",
          // Centred on the letter's ink: its box ends in the letter spacing, which the glyph does not take.
          left: p.letterSpacing ? `calc(50% - ${p.letterSpacing / 2}px)` : "50%",
          top: 0,
          transform:
            squeeze < 1 ? `translateX(-50%) translateX(${-off * squeeze}px) scaleX(${squeeze})` : "translateX(-50%)",
          letterSpacing: 0,
          whiteSpace: "pre",
          visibility: "visible",
          ...p.style,
        }}
      >
        {p.glyph}
      </span>
    </span>
  );
}

/**
 * A scrambling title's characters: settled letters and white space as text, each unsettled letter as a box the width
 * of its own character (drawn hidden) with its glyph centred over it, so the words keep their settled width and break
 * where the settled text breaks. A glyph whose ink is wider than its letter is squeezed across to the letter's width,
 * centred on it, so it never
 * reaches into the next letter's place. Each word is kept from breaking between its letters' boxes, as plain text does.
 */
function scrambled(chars: readonly ScrambleChar[], runs: readonly TextRun[], font: ScrambleFont): ReactNode[] {
  const out: ReactNode[] = [];
  let word: ReactNode[] = [];
  let plain = "";
  let plainAt = 0;
  let offset = 0;
  const flushPlain = (into: ReactNode[]) => {
    if (plain) into.push(<span key={`t${plainAt}`}>{marked(plain, plainAt, runs)}</span>);
    plain = "";
  };
  const flushWord = () => {
    flushPlain(word);
    if (word.length)
      out.push(
        <span key={`w${offset}`} style={{ whiteSpace: "nowrap" }}>
          {word}
        </span>,
      );
    word = [];
  };
  for (const { char, glyph } of chars) {
    const at = offset;
    offset += char.length;
    const space = /\s/.test(char);
    if (space) flushWord();
    if (glyph === null) {
      if (!plain) plainAt = at;
      plain += char;
      if (space) flushPlain(out);
      continue;
    }
    flushPlain(word);
    const run = runAt(at, runs);
    const w = run?.weight;
    const weight = w === undefined ? font.weight : typeof w === "number" ? w : w === "normal" ? 400 : 700;
    const italic = run?.italic ?? font.italic;
    word.push(
      <ScrambleGlyph
        key={`g${at}`}
        char={marked(char, at, runs)}
        letter={char}
        glyph={glyph}
        font={`${italic ? "italic " : ""}${weight} ${font.size}px ${font.family}`}
        letterSpacing={font.letterSpacing}
        style={run ? runStyle(run) : {}}
      />,
    );
  }
  flushWord();
  flushPlain(out);
  return out;
}

/**
 * Whether word `index` shows at `rel`, words coming in `stagger` seconds apart, in ticks: as doubles the 4th word at
 * 0.1 s apart starts at 0.30000000000000004, a frame after frame 9 starts.
 */
export function wordShown(index: number, stagger: number, rel: number, duration: number): boolean {
  const now = secondsToTicks(rel);
  return now >= secondsToTicks(index * stagger) && now <= secondsToTicks(duration);
}

function words(
  text: string,
  rel: number,
  anim: Pick<Animation, "in" | "stagger">,
  duration: number,
  runs: readonly TextRun[] = NO_RUNS,
) {
  const parts = text.split(/(\s+)/);
  const wordCount = titleWords(text).length;
  const stagger = anim.stagger ?? (wordCount > 0 ? anim.in / wordCount : 0);
  let i = 0;
  let offset = 0;
  return parts.map((part, idx) => {
    const at = offset;
    offset += part.length;
    if (part.trim().length === 0)
      return (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed string, never reordered.
          key={idx}
        >
          {marked(part, at, runs)}
        </span>
      );
    const shown = wordShown(i++, stagger, rel, duration);
    return (
      <span
        // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one fixed string, never reordered.
        key={idx}
        style={{ opacity: shown ? 1 : 0 }}
      >
        {marked(part, at, runs)}
      </span>
    );
  });
}

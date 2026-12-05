import { hash, random } from "../../jsx/random";
import { secondsToTicks } from "../../time";

/** What a scramble uses where the file leaves a field out. `in` is the animation's own default (0.5 s). */
export const SCRAMBLE_DEFAULTS = {
  /** Uppercase letters without I (a narrow letter that reads as a gap), and four marks. */
  glyphs: "ABCDEFGHJKLMNOPQRSTUVWXYZ#%&@",
  step: 1 / 15,
  stagger: 0.06,
} as const;

/** The fields of a title's `animation` a scramble reads. */
export interface ScrambleTiming {
  readonly in?: number | undefined;
  readonly stagger?: number | undefined;
  readonly step?: number | undefined;
  readonly glyphs?: string | undefined;
  readonly seed?: number | undefined;
}

/** How many letters of `text` scramble: every character but white space. */
export function scrambleLetters(text: string): number {
  return [...text].filter((ch) => !/\s/.test(ch)).length;
}

/** Seconds into the title its last letter settles: `in + stagger × (letters − 1)`; `in` when there is no letter. */
export function scrambleSettleSeconds(text: string, anim: ScrambleTiming): number {
  const letters = scrambleLetters(text);
  const stagger = anim.stagger ?? SCRAMBLE_DEFAULTS.stagger;
  return (anim.in ?? 0.5) + stagger * Math.max(0, letters - 1);
}

/** One character of a scrambling title: what it is, and the glyph it shows instead while it has not settled. */
export interface ScrambleChar {
  /** The character as the text has it. */
  readonly char: string;
  /** The glyph shown in its place, or `null` once it has settled (and always for white space). */
  readonly glyph: string | null;
}

/**
 * The title's characters `rel` seconds after it starts, as a scramble draws them. Letter i (white space not counted)
 * settles at `in + i × stagger`; until then it shows a glyph picked from `glyphs` by the title's id, the seed, the
 * letter and the step, so the same moment always shows the same glyphs. Steps and settles are counted in ticks, so a
 * glyph changes and a letter settles on the frame a person would expect, not one late from float noise.
 */
export function scrambleAt(text: string, anim: ScrambleTiming, id: string, rel: number): ScrambleChar[] {
  const glyphs = [...(anim.glyphs ?? SCRAMBLE_DEFAULTS.glyphs)];
  const relTicks = secondsToTicks(rel);
  const stepTicks = Math.max(1, secondsToTicks(anim.step ?? SCRAMBLE_DEFAULTS.step));
  const step = Math.floor(Math.max(0, relTicks) / stepTicks);
  const inTicks = secondsToTicks(anim.in ?? 0.5);
  const staggerTicks = secondsToTicks(anim.stagger ?? SCRAMBLE_DEFAULTS.stagger);
  const key = anim.seed === undefined ? id : `${id}|${anim.seed}`;
  let letter = 0;
  return [...text].map((char) => {
    if (/\s/.test(char)) return { char, glyph: null };
    const i = letter++;
    if (relTicks >= inTicks + i * staggerTicks) return { char, glyph: null };
    const pick = Math.floor(random(hash(`${key}|${i}|${step}`))() * glyphs.length);
    return { char, glyph: glyphs[pick] ?? char };
  });
}

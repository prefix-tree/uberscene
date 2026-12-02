// How a `<Nested>` is heard: its own tracks' sound, through its stretch of the outer timeline, under its own gain.
import { endSeconds, loopPasses, secondsSinceStart, startSeconds } from "@uberscene/sdk/resolver";

import {
  type AudioOccurrence,
  buildAudioPlan,
  buildGainEnvelope,
  multiplyEnvelopes,
  round,
} from "../../model/audio-plan";
import type { Sound, SoundInput } from "../element";

function occurrences({ state, placement: p, track, from, to, resolveNested }: SoundInput<"nested">): AudioOccurrence[] {
  const inner = resolveNested?.(p);
  const src = p.source;
  if (!inner || !src) return [];
  const start = startSeconds(p);
  const end = endSeconds(p);
  const outerEnvelope = buildGainEnvelope(p, track, state, start, end);
  // Source seconds after `in` the window covers; a looped scene is heard once per pass it crosses.
  const advance = (t: number): number => secondsSinceStart(p, t) * src.speed;
  const passes = loopPasses(src, advance(Math.max(from, start)), advance(Math.min(to, end)));
  const cycle = src.out - src.in;
  return passes.flatMap((pass) => {
    // shortcut: a nested placement plays at its constant speed, its own speed keys and freezes are ignored; map through rampInverse/freezeShift if nested ramps are wanted.
    // Inside a pass, the scene second at a source advance, and the outer time a scene second is heard at; a backward
    // pass runs from the pass's end.
    const passOuter = start + pass.start / src.speed;
    const toInner = (a: number): number => src.in + (pass.backward ? cycle - (a - pass.start) : a - pass.start);
    const toOuter = (t: number): number => passOuter + (pass.backward ? cycle - (t - src.in) : t - src.in) / src.speed;
    const [a, b] = [toInner(pass.from), toInner(pass.to)];
    // One pass keeps the ids it always had; with several, each pass has its own, and shares its buffers by range.
    const prefix = passes.length > 1 || pass.index > 0 ? `${p.id}/${pass.index}` : p.id;
    const along = <T extends readonly (readonly [number, number])[]>(points: T) => {
      const moved = points.map(([t, v]) => [round(toOuter(t)), v] as const);
      return pass.backward ? moved.reverse() : moved;
    };
    return buildAudioPlan(inner, Math.min(a, b), Math.max(a, b), resolveNested)
      .map((o): AudioOccurrence => {
        const [s, e] = [toOuter(o.compStart), toOuter(o.compEnd)];
        const compStart = Math.max(start, Math.min(s, e));
        const compEnd = Math.min(end, Math.max(s, e));
        const reverse = pass.backward ? !o.reverse : o.reverse === true;
        const { reverse: _reverse, ...rest } = o;
        return {
          ...rest,
          id: `${prefix}/${o.id}`,
          compStart,
          compEnd,
          speed: o.speed * src.speed,
          ...(o.rate ? { rate: along(o.rate).map(([t, v]) => [t, v * src.speed] as const) } : {}),
          gain: multiplyEnvelopes([along(o.gain), outerEnvelope], compStart, compEnd),
          ...(reverse ? { reverse: true as const } : {}),
        };
      })
      .filter((o) => o.compEnd > o.compStart);
  });
}

export const nestedSound: Sound<"nested"> = {
  occurrences,
  // What its own tracks hold is not looked into: a nested sequence is taken to make a sound.
  heard: () => true,
};

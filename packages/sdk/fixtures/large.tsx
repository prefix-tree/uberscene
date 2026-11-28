import type { ReactElement } from "react";

import { Audio, Clip, Composition, Title, Track } from "@uberscene/kit";

/**
 * A synthetic project of `n` clips for benchmarks: three sequence tracks of
 * short clips (every fourth one keyframed with an effect), a free overlay
 * track of titles anchored to clips, and one audio bed. Uses the sample
 * manifest's assets. Deterministic; no source text, so nothing is "generated".
 *
 * With `links`, each title's opacity is a prop link to the keyed opacity of the
 * clip it is anchored to, so every resolve lowers links into keys.
 */
export function buildLarge(
  n: number,
  { links = false }: { links?: boolean } = {},
): { default: () => ReactElement; defaults: Record<string, never> } {
  const tracks: ReactElement[][] = [[], [], []];
  for (let i = 0; i < n; i++) {
    const city = i % 2 === 1;
    const inSec = city ? (i * 3) % 9 : (i * 7) % 50;
    const length = 1 + (i % 3);
    const keyed =
      i % 4 === 0
        ? {
            transform: {
              opacity: [
                { at: 0, value: 0, easing: "easeOutCubic" as const },
                { at: 0.5, value: 1 },
              ],
            },
            effects: [{ type: "blur" as const, radius: 2 }],
          }
        : {};
    tracks[i % 3]!.push(
      <Clip
        key={`c${i}`}
        id={`c${i}`}
        src={city ? "asset:city" : "asset:interview"}
        in={inSec}
        out={inSec + length}
        fit="cover"
        {...keyed}
      />,
    );
  }
  const titles: ReactElement[] = [];
  for (let k = 0; k * 4 < n; k++) {
    titles.push(
      <Title
        key={`t${k}`}
        id={`t${k}`}
        anchor={`c${k * 4}`}
        offset={0.2}
        duration={1}
        style={{ size: 40 }}
        {...(links ? { transform: { opacity: { link: `c${k * 4}.transform.opacity` } } } : {})}
      >{`Title ${k}`}</Title>,
    );
  }
  const element = (
    <Composition fps={30} width={1920} height={1080}>
      <Track id="v1">{tracks[0]}</Track>
      <Track id="v2">{tracks[1]}</Track>
      <Track id="v3">{tracks[2]}</Track>
      <Track id="overlays">{titles}</Track>
      <Track id="music" layout="free" role="music">
        <Audio id="bed" src="asset:bed" start={0} duration="fill" volume={0.2} duck={{ under: "v1", to: 0.1 }} />
      </Track>
    </Composition>
  );
  return { default: () => element, defaults: {} };
}

/**
 * A chain of `n` titles, each starting where the one before ends, written last first: the order that takes the
 * resolver the most passes to place.
 */
export function buildChain(n: number): { default: () => ReactElement; defaults: Record<string, never> } {
  const titles = Array.from({ length: n }, (_, k) => n - 1 - k).map((i) =>
    i === 0 ? (
      <Title key={i} id="t0" start={0} duration={1}>
        0
      </Title>
    ) : (
      <Title key={i} id={`t${i}`} anchor={`t${i - 1}.end`} duration={1}>
        {String(i)}
      </Title>
    ),
  );
  const element = (
    <Composition fps={30} width={1280} height={720}>
      <Track id="over" layout="free">
        {titles}
      </Track>
    </Composition>
  );
  return { default: () => element, defaults: {} };
}

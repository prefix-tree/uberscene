// The film's first eleven seconds at its final quality (`opening.ts`): three transitions, no cut, with its type.
import { Composition, Layer, Three, Track } from "@uberscene/kit";

import { condensed, mono, Type } from "./label";
import { FPS, shutter } from "./lens";
import { SLICE, slice } from "./opening";

/** The fonts the type is set in, for the export to load. */
export { condensed, mono };

/** `--props '{"review":true}'` draws it at two thirds the size with half the shutter's draws: a fifth of the time. */
export default function Slice({ review = false }: { review?: boolean }) {
  const size = review ? 2 / 3 : 1;
  return (
    <Composition fps={FPS} width={1080 * size} height={1920 * size} motionBlur={shutter(review ? 12 : undefined)}>
      <Track id="picture" layout="free">
        <Three
          id="stage"
          start={0}
          duration={SLICE}
          setup={slice}
          effects={[
            { type: "bloom", threshold: 0.72, radius: 18 * size, intensity: 0.5 },
            { type: "chromaticAberration", radial: true, distance: 2.5 * size },
            { type: "vignette", amount: 0.55 },
            { type: "grain", amount: 0.055 },
          ]}
        />
      </Track>
      <Track id="words" layout="free">
        <Layer id="type" start={0} duration={SLICE}>
          <Type size={size} />
        </Layer>
      </Track>
    </Composition>
  );
}

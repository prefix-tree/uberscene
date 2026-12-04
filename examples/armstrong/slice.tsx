// The film's first twelve seconds at its final quality (`slice.ts`): three transitions, no cut.
import { Composition, Three, Track } from "@uberscene/kit";

import { FPS, shutter } from "./lens";
import { SLICE, slice } from "./opening";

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
    </Composition>
  );
}

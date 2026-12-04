// The film's first twelve seconds at its final quality (`slice.ts`): three transitions, no cut.
import { Composition, Three, Track } from "@uberscene/kit";

import { FPS, SHUTTER } from "./lens";
import { SLICE, slice } from "./opening";

export default function Slice() {
  return (
    <Composition fps={FPS} width={1080} height={1920} motionBlur={SHUTTER}>
      <Track id="picture" layout="free">
        <Three
          id="stage"
          start={0}
          duration={SLICE}
          setup={slice}
          effects={[
            { type: "bloom", threshold: 0.72, radius: 18, intensity: 0.5 },
            { type: "chromaticAberration", radial: true, distance: 2.5 },
            { type: "vignette", amount: 0.55 },
            { type: "grain", amount: 0.055 },
          ]}
        />
      </Track>
    </Composition>
  );
}

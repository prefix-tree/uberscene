// One frame of the film at its final quality: the desk, the prints, the model, the lamp and the lens.
import { Composition, Three, Track } from "@uberscene/kit";

import { FPS, SHUTTER } from "./lens";
import { PRINTS, room } from "./set";

export default function Still() {
  return (
    <Composition fps={FPS} width={1080} height={1920} motionBlur={SHUTTER}>
      <Track id="picture" layout="free">
        <Three
          id="stage"
          start={0}
          duration={2}
          setup={(setup) => {
            const made = room(setup);
            return ({ time }) =>
              made.frame(
                {
                  from: [-0.3, 0.66, 1.02],
                  focus: [PRINTS.helmet.x, 0.005, PRINTS.helmet.z - 0.02],
                  aperture: 0.009,
                  fov: 40,
                },
                time,
              );
          }}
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

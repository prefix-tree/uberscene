import { Clip, Composition, Track } from "@uberscene/kit";

// lightRays: Draws the picture's highlights out into shafts of light from a point.
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="main">
        <Clip
          id="shot"
          src="asset:redCup"
          in={18}
          out={21}
          fit="cover"
          effects={[
            {
              type: "lightRays",
              center: [0.85, 0.1],
              threshold: 0.7,
              intensity: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 2.2 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

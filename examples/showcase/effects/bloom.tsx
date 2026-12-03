import { Clip, Composition, Track } from "@uberscene/kit";

// bloom: Spreads the picture's highlights into a soft haze. For a halo around a title or a shape, use glow.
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
              type: "bloom",
              threshold: 0.7,
              radius: 14,
              intensity: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 1.6 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

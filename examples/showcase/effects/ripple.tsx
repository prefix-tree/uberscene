import { Clip, Composition, Track } from "@uberscene/kit";

// ripple: Sends rings out from a point across the picture, as ripples on water.
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="main">
        <Clip
          id="shot"
          src="asset:coffee"
          in={12}
          out={15}
          fit="cover"
          effects={[
            {
              type: "ripple",
              wavelength: 48,
              speed: 80,
              amplitude: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 6 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

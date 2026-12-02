import { Clip, Composition, Track } from "@uberscene/kit";

// waveWarp: Bends the picture in travelling waves, as a flag or a heat haze.
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="main">
        <Clip
          id="shot"
          src="asset:coffeeWide"
          in={4}
          out={7}
          fit="cover"
          effects={[
            {
              type: "waveWarp",
              wavelength: 90,
              speed: 60,
              amplitude: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 8 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

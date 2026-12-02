import { Clip, Composition, Track } from "@uberscene/kit";

// directionalBlur: Smears the picture along one direction, as fast motion does. For a radial blur, use zoomBlur.
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="main">
        <Clip
          id="shot"
          src="asset:espresso"
          in={2}
          out={5}
          fit="cover"
          effects={[
            {
              type: "directionalBlur",
              length: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 40 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

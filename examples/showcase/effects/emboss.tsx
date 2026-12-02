import { Clip, Composition, Track } from "@uberscene/kit";

// emboss: Lights the picture's brightness as a raised relief, from one side.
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
              type: "emboss",
              distance: 3,
              strength: [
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

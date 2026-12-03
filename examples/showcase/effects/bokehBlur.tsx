import { Clip, Composition, Track } from "@uberscene/kit";

// bokehBlur: Throws the picture out of focus as a lens does, its highlights blooming into discs.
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
              type: "bokehBlur",
              highlights: 0.8,
              radius: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 16 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

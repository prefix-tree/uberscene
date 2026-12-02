import { Clip, Composition, Track } from "@uberscene/kit";

// kaleidoscope: Repeats a wedge of the picture around a point, mirrored, as a kaleidoscope does.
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
              type: "kaleidoscope",
              segments: 8,
              angle: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 45 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

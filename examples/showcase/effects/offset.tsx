import { Clip, Composition, Track } from "@uberscene/kit";

// offset: Moves the picture, what leaves one edge coming back in at the other.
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
              type: "offset",
              x: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 320 },
              ],
              y: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 90 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

import { Clip, Composition, Track } from "@uberscene/kit";

// mirror: Reflects one side of the picture onto the other.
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
              type: "mirror",
              position: [
                { at: 0.5, value: 1, easing: "easeInOut" },
                { at: 1.5, value: 0.5 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

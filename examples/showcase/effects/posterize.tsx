import { Clip, Composition, Track } from "@uberscene/kit";

// posterize: Cuts each channel's tones into a few flat bands, as a screen print.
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
              type: "posterize",
              levels: [
                { at: 0.5, value: 64, easing: "easeInOut" },
                { at: 1.5, value: 4 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

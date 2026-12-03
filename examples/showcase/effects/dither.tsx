import { Clip, Composition, Track } from "@uberscene/kit";

// dither: Cuts each channel to a few levels and mixes them in a pattern, as early computer graphics did.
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
              type: "dither",
              size: 2,
              levels: [
                { at: 0.5, value: 64, easing: "easeInOut" },
                { at: 1.5, value: 2 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

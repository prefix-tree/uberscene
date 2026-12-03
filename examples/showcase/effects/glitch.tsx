import { Clip, Composition, Track } from "@uberscene/kit";

// glitch: Breaks the picture up as a failing digital signal does: bands slide, blocks jump, colours split.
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
              type: "glitch",
              blockSize: 14,
              amount: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 0.85 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

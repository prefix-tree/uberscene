import { Clip, Composition, Track } from "@uberscene/kit";

// tiles: Lays the picture out as square tiles with grout between them.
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
              type: "tiles",
              color: "#20160f",
              size: [
                { at: 0.5, value: 1, easing: "easeInOut" },
                { at: 1.5, value: 24 },
              ],
              gap: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 3 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

import { Clip, Composition, Track } from "@uberscene/kit";

// bulge: Swells the picture around a point, as through a lens, or pinches it inward.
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
              type: "bulge",
              radius: 170,
              amount: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 0.7 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

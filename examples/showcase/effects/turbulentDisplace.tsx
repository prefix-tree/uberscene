import { Clip, Composition, Track } from "@uberscene/kit";

// turbulentDisplace: Pushes the picture about with churning noise, as through water or hot air.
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
              type: "turbulentDisplace",
              size: 90,
              evolution: 0.8,
              amplitude: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 26 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

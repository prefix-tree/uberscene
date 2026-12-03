import { Clip, Composition, Track } from "@uberscene/kit";

// tiltShift: Keeps a band of the picture sharp and blurs the rest, so a scene reads as a miniature.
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
              type: "tiltShift",
              center: [0.5, 0.6],
              width: 50,
              feather: 90,
              radius: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 9 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

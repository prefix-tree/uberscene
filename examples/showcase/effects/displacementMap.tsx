import { Clip, Composition, Track } from "@uberscene/kit";

// displacementMap: Moves the picture's pixels by the colours of a map image: glass, water or heat.
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="main">
        <Clip
          id="shot"
          src="asset:coffee"
          in={12}
          out={15}
          fit="cover"
          effects={[
            {
              type: "displacementMap",
              src: "asset:ripples",
              x: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 14 },
              ],
              y: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 14 },
              ],
            },
          ]}
        />
      </Track>
    </Composition>
  );
}

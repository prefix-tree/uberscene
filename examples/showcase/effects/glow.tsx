import { Clip, Composition, Title, Track } from "@uberscene/kit";

// glow: Lights a halo around the bright parts. For the haze of footage's own highlights, use bloom.
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="main">
        <Clip
          id="backdrop"
          src="asset:espresso"
          in={10}
          out={13}
          fit="cover"
          effects={[
            { type: "blur", radius: 10 },
            { type: "brightness", amount: -0.35 },
          ]}
        />
      </Track>
      <Track id="text" layout="free">
        <Title
          id="word"
          start={0}
          duration={3}
          style={{ size: 128, color: "#e8a33d" }}
          effects={[
            {
              type: "glow",
              intensity: [
                { at: 0.5, value: 0, easing: "easeInOut" },
                { at: 1.5, value: 2 },
              ],
            },
          ]}
        >
          Crema
        </Title>
      </Track>
    </Composition>
  );
}

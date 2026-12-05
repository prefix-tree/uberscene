import { Composition, Title, Track } from "@uberscene/kit";

// Scramble: letters flicker through random glyphs and settle one by one, as if decoded.
const NIGHT = "#0e0f12";
const RED = "#ff2b1c";

export default function Video() {
  return (
    <Composition
      fps={30}
      width={640}
      height={360}
      background={{ type: "color", color: NIGHT }}
      theme={{
        extends: "midnight",
        motion: "none",
        fonts: { heading: "Inter", body: "Inter" },
        palette: { primary: RED, accent: RED, background: NIGHT, text: "#ffffff" },
      }}
    >
      <Track id="text" layout="free">
        <Title
          id="word"
          start={0}
          duration={3}
          style={{ size: 84, weight: 800, color: RED, letterSpacing: 2 }}
          box={{ x: 320, y: 180, origin: "center" }}
          animation={{ type: "scramble", in: 0.4, stagger: 0.12, step: 1 / 15 }}
        >
          THE WILD
        </Title>
      </Track>
    </Composition>
  );
}

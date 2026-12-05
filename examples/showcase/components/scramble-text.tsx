import { Composition, ScrambleText, Track } from "@uberscene/kit";

// ScrambleText: a title that decodes from random glyphs, its letters settling one after another.
export default function Video() {
  return (
    <Composition
      fps={30}
      width={1920}
      height={1080}
      theme={{ extends: "midnight", palette: { primary: "#e8a33d", accent: "#e8a33d" } }}
    >
      <Track id="over" layout="free">
        <ScrambleText
          id="title"
          start={0}
          duration={3}
          text="SIGNAL FOUND"
          settle={0.5}
          every={0.08}
          style={{ size: 180, weight: 800, color: "$accent", letterSpacing: 6 }}
          box={{ x: 960, y: 540 }}
        />
      </Track>
    </Composition>
  );
}

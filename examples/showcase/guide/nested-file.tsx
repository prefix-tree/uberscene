import { Composition, Nested, Track } from "@uberscene/kit";

// Another file's default export: a vertical short, 540 by 960, with a prop for its accent colour.
import Kinetic from "../kinetic";

export default function Video() {
  return (
    <Composition fps={30} width={960} height={540} background={{ type: "color", color: "#101418" }}>
      {/* The whole short, drawn at its own size and fitted into a box here. */}
      <Track id="left" layout="free">
        <Nested
          id="amber"
          of={Kinetic}
          props={{ accent: "#e8a33d" }}
          start={0}
          duration={5}
          box={{ x: 150, y: 30, width: 270, height: 480 }}
          transform={{ borderRadius: 24 }}
        />
      </Track>
      {/* The same file with another accent, from two seconds in, and only the middle half of its height. */}
      <Track id="right" layout="free">
        <Nested
          id="teal"
          of={Kinetic}
          props={{ accent: "#3dd6c6" }}
          start={0}
          in={2}
          duration={5}
          volume={0}
          box={{ x: 500, y: 110, width: 360, height: 320 }}
          transform={{ crop: { y: 0.25, height: 0.5 }, borderRadius: 24 }}
        />
      </Track>
    </Composition>
  );
}

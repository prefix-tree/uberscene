import { Composition, Shape, Title, Track } from "@uberscene/kit";

// A circle written as four curved points, and a leaf written as the same four: the handles move with the points.
const k = 0.224; // 0.5 - 0.276: a quarter circle's handle, as a fraction of the box.
const circle = [
  { x: 0.5, y: 0, handleIn: { x: k, y: 0 }, handleOut: { x: 1 - k, y: 0 } },
  { x: 1, y: 0.5, handleIn: { x: 1, y: k }, handleOut: { x: 1, y: 1 - k } },
  { x: 0.5, y: 1, handleIn: { x: 1 - k, y: 1 }, handleOut: { x: k, y: 1 } },
  { x: 0, y: 0.5, handleIn: { x: 0, y: 1 - k }, handleOut: { x: 0, y: k } },
];
const leaf = [
  { x: 0.5, y: 0, handleIn: { x: 0.5, y: 0 }, handleOut: { x: 0.5, y: 0 } },
  { x: 0.9, y: 0.55, handleIn: { x: 0.95, y: 0.2 }, handleOut: { x: 0.85, y: 0.9 } },
  { x: 0.5, y: 1, handleIn: { x: 0.5, y: 1 }, handleOut: { x: 0.5, y: 1 } },
  { x: 0.1, y: 0.55, handleIn: { x: 0.15, y: 0.9 }, handleOut: { x: 0.05, y: 0.2 } },
];

export default function Video() {
  return (
    <Composition fps={30} width={960} height={540} background={{ type: "color", color: "#101418" }}>
      <Track id="shapes" layout="free">
        {/* An open curve that draws itself on: each point's handles pull the line through it. */}
        <Shape
          id="wave"
          type="path"
          start={0}
          duration={4}
          width={320}
          height={160}
          fill={{ type: "none" }}
          points={[
            { x: 0, y: 0.5, handleOut: { x: 0.17, y: -0.3 } },
            { x: 0.5, y: 0.5, handleIn: { x: 0.33, y: 1.3 }, handleOut: { x: 0.67, y: -0.3 } },
            { x: 1, y: 0.5, handleIn: { x: 0.83, y: 1.3 } },
          ]}
          stroke={{
            color: "#5bc0be",
            thickness: 8,
            lineCap: "round",
            trim: {
              end: [
                { at: 0, value: 0, easing: "easeInOut" },
                { at: 2, value: 1 },
              ],
            },
          }}
          box={{ x: 270, y: 240, origin: "center" }}
        />
        {/* A closed curve that morphs: four points with handles each side, a circle into a leaf and back. */}
        <Shape
          id="blob"
          type="path"
          closed
          start={0}
          duration={4}
          width={200}
          height={200}
          fill={[
            { at: 0.4, value: "#e8a33d", easing: "easeInOut" },
            { at: 2, value: "#7bd389", easing: "easeInOut" },
            { at: 3.6, value: "#e8a33d" },
          ]}
          points={[
            { at: 0.4, easing: "easeInOut", value: circle },
            { at: 2, easing: "easeInOut", value: leaf },
            { at: 3.6, value: circle },
          ]}
          box={{ x: 690, y: 240, origin: "center" }}
        />
      </Track>
      <Track id="labels" layout="free">
        <Title id="l1" start={0} duration={4} box={{ x: 270, y: 420, origin: "center" }} style={{ size: 24 }}>
          an open curve
        </Title>
        <Title id="l2" start={0} duration={4} box={{ x: 690, y: 420, origin: "center" }} style={{ size: 24 }}>
          a curved morph
        </Title>
      </Track>
    </Composition>
  );
}

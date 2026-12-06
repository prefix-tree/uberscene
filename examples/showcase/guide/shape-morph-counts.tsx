import { Composition, Shape, Title, Track } from "@uberscene/kit";

// Keys with different numbers of points: the list with fewer gains points on its longest sides, where its line already
// runs, so a triangle of three points and a circle of four curved points both turn into a star of ten.
const triangle = [
  { x: 0.5, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];
const k = 0.224; // 0.5 - 0.276: a quarter circle's handle, as a fraction of the box.
const circle = [
  { x: 0.5, y: 0, handleIn: { x: k, y: 0 }, handleOut: { x: 1 - k, y: 0 } },
  { x: 1, y: 0.5, handleIn: { x: 1, y: k }, handleOut: { x: 1, y: 1 - k } },
  { x: 0.5, y: 1, handleIn: { x: 1 - k, y: 1 }, handleOut: { x: k, y: 1 } },
  { x: 0, y: 0.5, handleIn: { x: 0, y: 1 - k }, handleOut: { x: 0, y: k } },
];
// Ten points, outer and inner in turn, starting at the top as the other two do.
const star = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 === 0 ? 0.5 : 0.2;
  const a = -Math.PI / 2 + (i * Math.PI) / 5;
  return { x: 0.5 + r * Math.cos(a), y: 0.5 + r * Math.sin(a) };
});

export default function Video() {
  return (
    <Composition fps={30} width={960} height={540} background={{ type: "color", color: "#101418" }}>
      <Track id="shapes" layout="free">
        {/* Three points into ten. */}
        <Shape
          id="triangle"
          type="polygon"
          start={0}
          duration={4}
          width={220}
          height={220}
          fill="#e8a33d"
          points={[
            { at: 0.4, value: triangle, easing: "easeInOut" },
            { at: 2, value: star, easing: "easeInOut" },
            { at: 3.6, value: triangle },
          ]}
          box={{ x: 270, y: 250, origin: "center" }}
        />
        {/* Four curved points into ten straight ones: the curves are cut on the curve, then straighten. */}
        <Shape
          id="circle"
          type="path"
          closed
          start={0}
          duration={4}
          width={220}
          height={220}
          fill="#5bc0be"
          points={[
            { at: 0.4, value: circle, easing: "easeInOut" },
            { at: 2, value: star, easing: "easeInOut" },
            { at: 3.6, value: circle },
          ]}
          box={{ x: 690, y: 250, origin: "center" }}
        />
        <Title id="l1" start={0} duration={4} box={{ x: 270, y: 420, origin: "center" }} style={{ size: 24 }}>
          three points to ten
        </Title>
        <Title id="l2" start={0} duration={4} box={{ x: 690, y: 420, origin: "center" }} style={{ size: 24 }}>
          four curves to ten points
        </Title>
      </Track>
    </Composition>
  );
}

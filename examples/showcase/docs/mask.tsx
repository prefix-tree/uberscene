import { Clip, Composition, Mask, Track } from "@uberscene/kit";

// Left: two masks joined, an oval less a soft band across it. Right: a drawn outline whose points move by keys,
// widening from a narrow slot to most of the shot, faded in as it opens.
const slot = [
  { x: 180, y: 40 },
  { x: 260, y: 40 },
  { x: 260, y: 208 },
  { x: 180, y: 208 },
];
const wide = [
  { x: 30, y: 20 },
  { x: 410, y: 20 },
  { x: 410, y: 228 },
  { x: 30, y: 228 },
];

export default function Video() {
  return (
    <Composition fps={30} width={960} height={540} background={{ type: "color", color: "#f3ead6" }}>
      <Track id="main" layout="free">
        <Clip
          id="shot"
          src="asset:redCup"
          start={0}
          in={18}
          out={21}
          fit="cover"
          box={{ x: 250, y: 270, width: 440, height: 248, origin: "center" }}
        >
          <Mask id="oval" shape={{ ellipse: { cx: 0.5, cy: 0.5, rx: 0.45, ry: 0.45 } }} />
          <Mask id="band" mode="subtract" shape={{ rect: { x: 0, y: 0.44, width: 1, height: 0.12 } }} feather={6} />
        </Clip>
        <Clip
          id="pour"
          src="asset:redCup"
          start={0}
          in={30}
          out={33}
          fit="cover"
          box={{ x: 710, y: 270, width: 440, height: 248, origin: "center" }}
        >
          <Mask
            id="opening"
            type="drawn"
            path={{
              points: [
                { at: 0, value: slot, easing: "easeInOut" },
                { at: 2.5, value: wide },
              ],
            }}
            opacity={[
              { at: 0, value: 0.3 },
              { at: 1, value: 1 },
            ]}
            feather={4}
          />
        </Clip>
      </Track>
    </Composition>
  );
}

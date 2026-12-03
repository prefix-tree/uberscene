import { Camera, Composition, Shape, Title, Track } from "@uberscene/kit";

/**
 * One camera move, five depths. The camera pans 520 px to the right and closes in a little, and that is the only
 * motion written: each track takes the share of it its `depth` gives. The sky, three focal lengths back, moves a
 * quarter as far; the two rows of buildings a third and a half; the title, at the camera's own depth, all of it; and
 * the grass, in front of the focal plane, twice as far. Tracks still draw in the order they are written, far to near.
 */
const NIGHT = "#0e1430";
const SKY = "#1a2452";
const STAR = "#f4ecd0";
const FAR = "#27336e";
const MID = "#3a4c9c";
const LIT = "#ffd27a";
const PAPER = "#ffffff";
const GRASS = "#0a2a22";
const BLADE = "#12443a";

const HORIZON = 600;

/** Stars: where each sits, and how big it is. */
const STARS = [
  [40, 90, 6],
  [210, 190, 4],
  [330, 60, 5],
  [520, 150, 7],
  [700, 80, 4],
  [860, 210, 5],
  [1010, 110, 6],
  [1180, 60, 4],
  [1290, 170, 7],
  [1420, 90, 5],
] as const;

/** A row of buildings: each one's left edge, its width and its height above the horizon. */
const FAR_ROW = [
  [-60, 150, 190],
  [120, 110, 260],
  [260, 170, 170],
  [470, 120, 300],
  [620, 190, 210],
  [850, 130, 270],
  [1010, 160, 180],
  [1200, 120, 310],
  [1350, 180, 200],
  [1560, 140, 250],
] as const;
const MID_ROW = [
  [-100, 220, 230],
  [180, 160, 360],
  [400, 240, 190],
  [700, 170, 330],
  [930, 260, 240],
  [1250, 180, 380],
  [1490, 230, 210],
  [1780, 190, 300],
] as const;

/** Tufts of grass in front: each one's centre and its height. */
const TUFTS = [
  [80, 150],
  [420, 210],
  [760, 130],
  [1130, 230],
  [1500, 160],
  [1870, 220],
  [2240, 140],
  [2600, 200],
] as const;

export default function Video() {
  return (
    <Composition fps={30} width={1280} height={720} background={{ type: "color", color: NIGHT }}>
      <Camera
        id="cam"
        x={[
          { at: 0, value: 0, easing: "easeInOut" },
          { at: 6, value: 520 },
        ]}
        zoom={[
          { at: 0, value: 1, easing: "easeInOut" },
          { at: 6, value: 1.12 },
        ]}
      >
        {/* Far: the camera's move reaches the sky by a quarter. */}
        <Track id="sky" layout="free" depth={3}>
          <Shape
            id="band"
            type="rectangle"
            start={0}
            duration={6}
            width={1900}
            height={700}
            fill={SKY}
            box={{ x: -200, y: HORIZON - 380, origin: "topLeft" }}
          />
          <Shape
            id="moon"
            type="circle"
            start={0}
            duration={6}
            width={120}
            height={120}
            fill={STAR}
            box={{ x: 1060, y: 250, origin: "center" }}
          />
          {STARS.map(([x, y, size], i) => (
            <Shape
              key={`star-${x}`}
              id={`star-${i}`}
              type="circle"
              start={0}
              duration={6}
              width={size}
              height={size}
              fill={STAR}
              box={{ x, y, origin: "center" }}
            />
          ))}
        </Track>
        {/* Two rows of buildings, the farther one slower: a third and a half of the move. */}
        <Track id="far-row" layout="free" depth={2}>
          {FAR_ROW.map(([x, width, height], i) => (
            <Shape
              key={`far-${x}`}
              id={`far-${i}`}
              type="rectangle"
              start={0}
              duration={6}
              width={width}
              height={height + 140}
              fill={FAR}
              box={{ x, y: HORIZON - height, origin: "topLeft" }}
            />
          ))}
        </Track>
        <Track id="mid-row" layout="free" depth={1}>
          {MID_ROW.map(([x, width, height], i) => (
            <Shape
              key={`mid-${x}`}
              id={`mid-${i}`}
              type="rectangle"
              start={0}
              duration={6}
              width={width}
              height={height + 140}
              fill={MID}
              box={{ x, y: HORIZON - height, origin: "topLeft" }}
            />
          ))}
          {MID_ROW.map(([x, width, height], i) => (
            <Shape
              key={`window-${x}`}
              id={`window-${i}`}
              type="rectangle"
              start={0}
              duration={6}
              width={26}
              height={34}
              cornerRadius={4}
              fill={LIT}
              box={{ x: x + width / 2, y: HORIZON - height + 60, origin: "center" }}
            />
          ))}
        </Track>
        {/* No depth: the title moves exactly with the camera, as every track did before. */}
        <Track id="words" layout="free">
          <Title
            id="headline"
            start={0}
            duration={6}
            box={{ x: 900, y: 300, origin: "center" }}
            style={{ size: 120, weight: 800, color: PAPER, letterSpacing: 4 }}
          >
            DEPTH
          </Title>
          <Title
            id="line"
            start={0}
            duration={6}
            box={{ x: 900, y: 400, origin: "center" }}
            style={{ size: 30, weight: 600, color: STAR, letterSpacing: 6 }}
          >
            ONE CAMERA, FIVE LAYERS
          </Title>
        </Track>
        {/* Near: in front of the focal plane, the grass takes the move twice over. */}
        <Track id="grass" layout="free" depth={-0.5}>
          <Shape
            id="ground"
            type="rectangle"
            start={0}
            duration={6}
            width={3200}
            height={200}
            fill={GRASS}
            box={{ x: -300, y: 610, origin: "topLeft" }}
          />
          {TUFTS.map(([x, height], i) => (
            <Shape
              key={`tuft-${x}`}
              id={`tuft-${i}`}
              type="ellipse"
              start={0}
              duration={6}
              width={130}
              height={height}
              fill={BLADE}
              box={{ x, y: 630, origin: "center" }}
            />
          ))}
        </Track>
      </Camera>
    </Composition>
  );
}

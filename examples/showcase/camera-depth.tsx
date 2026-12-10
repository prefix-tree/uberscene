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
  { id: "star-0", x: 40, y: 90, size: 6 },
  { id: "star-1", x: 210, y: 190, size: 4 },
  { id: "star-2", x: 330, y: 60, size: 5 },
  { id: "star-3", x: 520, y: 150, size: 7 },
  { id: "star-4", x: 700, y: 80, size: 4 },
  { id: "star-5", x: 860, y: 210, size: 5 },
  { id: "star-6", x: 1010, y: 110, size: 6 },
  { id: "star-7", x: 1180, y: 60, size: 4 },
  { id: "star-8", x: 1290, y: 170, size: 7 },
  { id: "star-9", x: 1420, y: 90, size: 5 },
] as const;

/**
 * A row of buildings: each one's left edge, its width and its height above the horizon. The nearer row makes two
 * elements of each building, its wall and its window, so it numbers them.
 */
const FAR_ROW = [
  { id: "far-0", x: -60, width: 150, height: 190 },
  { id: "far-1", x: 120, width: 110, height: 260 },
  { id: "far-2", x: 260, width: 170, height: 170 },
  { id: "far-3", x: 470, width: 120, height: 300 },
  { id: "far-4", x: 620, width: 190, height: 210 },
  { id: "far-5", x: 850, width: 130, height: 270 },
  { id: "far-6", x: 1010, width: 160, height: 180 },
  { id: "far-7", x: 1200, width: 120, height: 310 },
  { id: "far-8", x: 1350, width: 180, height: 200 },
  { id: "far-9", x: 1560, width: 140, height: 250 },
] as const;
const MID_ROW = [
  { n: 0, x: -100, width: 220, height: 230 },
  { n: 1, x: 180, width: 160, height: 360 },
  { n: 2, x: 400, width: 240, height: 190 },
  { n: 3, x: 700, width: 170, height: 330 },
  { n: 4, x: 930, width: 260, height: 240 },
  { n: 5, x: 1250, width: 180, height: 380 },
  { n: 6, x: 1490, width: 230, height: 210 },
  { n: 7, x: 1780, width: 190, height: 300 },
] as const;

/** Tufts of grass in front: each one's centre and its height. */
const TUFTS = [
  { id: "tuft-0", x: 80, height: 150 },
  { id: "tuft-1", x: 420, height: 210 },
  { id: "tuft-2", x: 760, height: 130 },
  { id: "tuft-3", x: 1130, height: 230 },
  { id: "tuft-4", x: 1500, height: 160 },
  { id: "tuft-5", x: 1870, height: 220 },
  { id: "tuft-6", x: 2240, height: 140 },
  { id: "tuft-7", x: 2600, height: 200 },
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
          {STARS.map((star) => (
            <Shape
              key={star.id}
              id={star.id}
              type="circle"
              start={0}
              duration={6}
              width={star.size}
              height={star.size}
              fill={STAR}
              box={{ x: star.x, y: star.y, origin: "center" }}
            />
          ))}
        </Track>
        {/* Two rows of buildings, the farther one slower: a third and a half of the move. */}
        <Track id="far-row" layout="free" depth={2}>
          {FAR_ROW.map((building) => (
            <Shape
              key={building.id}
              id={building.id}
              type="rectangle"
              start={0}
              duration={6}
              width={building.width}
              height={building.height + 140}
              fill={FAR}
              box={{ x: building.x, y: HORIZON - building.height, origin: "topLeft" }}
            />
          ))}
        </Track>
        <Track id="mid-row" layout="free" depth={1}>
          {MID_ROW.map((building) => (
            <Shape
              key={building.n}
              id={`mid-${building.n}`}
              type="rectangle"
              start={0}
              duration={6}
              width={building.width}
              height={building.height + 140}
              fill={MID}
              box={{ x: building.x, y: HORIZON - building.height, origin: "topLeft" }}
            />
          ))}
          {MID_ROW.map((building) => (
            <Shape
              key={building.n}
              id={`window-${building.n}`}
              type="rectangle"
              start={0}
              duration={6}
              width={26}
              height={34}
              cornerRadius={4}
              fill={LIT}
              box={{ x: building.x + building.width / 2, y: HORIZON - building.height + 60, origin: "center" }}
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
          {TUFTS.map((tuft) => (
            <Shape
              key={tuft.id}
              id={tuft.id}
              type="ellipse"
              start={0}
              duration={6}
              width={130}
              height={tuft.height}
              fill={BLADE}
              box={{ x: tuft.x, y: 630, origin: "center" }}
            />
          ))}
        </Track>
      </Camera>
    </Composition>
  );
}

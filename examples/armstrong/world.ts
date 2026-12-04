// The film's one world and its one camera. Everything the picture shows is an object here: the desk and the prints
// lying on it, the Gemini capsule, the Moon and the lander out in the dark above the desk. The camera never cuts; it
// travels from one to the next, and where two places are too far apart to fly between, a card in front of the lens
// (a print that fills the frame, a wash of white or of the computer's green) covers the step.
//
// `T` names the moments of the path, in seconds; the words in `video.tsx` read the same table.
import type { ThreeSetupFunction } from "@uberscene/kit";

/** The moments of the camera's path, in seconds of the film. */
export const T = {
  // 1. The helmet portrait; the push into its visor, and through.
  open: 0,
  through: 3.2,
  // 2. Gemini 8, spinning faster.
  capsule: 4.5,
  whip: 9.3,
  // 3. The spin settles on a print; pull back, it lies on the desk.
  print: 11,
  desk: 13.5,
  // 4. Across the desk into the LLRV print, and up into its white sky.
  toTrainer: 14.5,
  trainer: 16.5,
  sky: 19.5,
  // 5. Dip to black; the desk again, at night; the year.
  dip: 21.6,
  night: 22.6,
  year: 23,
  // 6. Up from the desk to the Moon, and to the lander in front of it.
  tilt: 26,
  moon: 29,
  lander: 32.5,
  apart: 33,
  // 7. In through the lander's window to the computer's display.
  window: 36,
  display: 38.5,
  alarm: 40,
  // 8. Through the display, low over the Moon.
  glow: 41.5,
  descent: 42.3,
  // 9. The fuel left, as a drawn ring; 10. the ring opens into his pulse; 11. the pulse lies down as the horizon.
  drawing: 48,
  ring: 49,
  pulse: 52,
  flat: 56,
  horizon: 58.5,
  // 12. The horizon is on the wall of Mission Control, in a print on the desk.
  screen: 62.3,
  control: 65,
  home: 68.5,
  // 13. Into the photograph taken after the landing.
  face: 71.5,
  end: 75,
} as const;

export const LENGTH = T.end;

type Vec = readonly [number, number, number];

/** A print on the desk: where its middle is, how wide it is, and its height over its width. */
interface Print {
  readonly asset: string;
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly aspect: number;
  readonly turn: number;
}

const PRINTS = {
  recovery: { asset: "asset:recovery", x: 0, z: 0, width: 0.3, aspect: 1, turn: 0 },
  trainer: { asset: "asset:llrv", x: 0.42, z: -0.08, width: 0.36, aspect: 1303 / 1919, turn: 0 },
  control: { asset: "asset:control", x: -0.44, z: 0.06, width: 0.36, aspect: 1291 / 1919, turn: 0 },
  after: { asset: "asset:inlm", x: 0.1, z: 0.42, width: 0.28, aspect: 1945 / 1896, turn: 0 },
  portrait: { asset: "asset:portrait64", x: -0.3, z: -0.4, width: 0.22, aspect: 1919 / 1536, turn: 0.12 },
} as const satisfies Record<string, Print>;

const FOV = 40;
const HALF = Math.tan((FOV / 2) * (Math.PI / 180));
/** How far the lens is from something this tall when it fills the frame's height. */
const fill = (height: number) => height / (2 * HALF);

// Where things are. The desk is at the origin; the portrait and the capsule are far above it, the Moon beyond.
const GATE: Vec = [0, 100, 0];
const CAPSULE: Vec = [0, 100, -9];
const MOON: Vec = [0, 45, -60];
const MOON_RADIUS = 10;
const LANDER: Vec = [0, 36, -44];
/** The ascent stage's middle once the lander has come apart, and the display inside it. */
const CABIN: Vec = [LANDER[0], LANDER[1] + 1.45, LANDER[2]];
const DISPLAY: Vec = [CABIN[0], CABIN[1], CABIN[2] - 0.15];
/** A point on a print, from fractions across and down its picture. */
const onPrint = (print: Print, u: number, v: number, height: number): Vec => [
  print.x + (u - 0.5) * print.width,
  height,
  print.z + (v - 0.5) * print.width * print.aspect,
];

/** The flight over the Moon: an arc in the plane of `y` and `z` through its middle, coming down. */
const ARC = { from: 0.95, to: 0.5, high: 2.5, low: 0.06 };
const overMoon = (angle: number, height: number): Vec => [
  MOON[0],
  MOON[1] + (MOON_RADIUS + height) * Math.cos(angle),
  MOON[2] + (MOON_RADIUS + height) * Math.sin(angle),
];
/** Where the horizon sits in the frame, as a fraction down it, seen from the landed lens looking level. */
export const HORIZON = 0.5 + Math.acos(MOON_RADIUS / (MOON_RADIUS + ARC.low)) / ((FOV * Math.PI) / 180);

const UP: Vec = [0, 1, 0];
/** Looking straight down at the desk, the top of a print is away from us. */
const AWAY: Vec = [0, 0, -1];

interface Key {
  readonly at: number;
  readonly from: Vec;
  readonly look: Vec;
  readonly up?: Vec;
}

const over = (print: Print, height: number): Key["from"] => [print.x, height, print.z];
const landedUp: Vec = [0, Math.cos(ARC.to), Math.sin(ARC.to)];
const landedAhead: Vec = [0, Math.sin(ARC.to), -Math.cos(ARC.to)];
const landed = overMoon(ARC.to, ARC.low);
const SCREEN = onPrint(PRINTS.control, 0.78, 0.17, 0);
const FACE = onPrint(PRINTS.after, 0.46, 0.44, 0);
const DESK_VIEW: Pick<Key, "from" | "look"> = { from: [0, 0.75, 0.95], look: [0, 0, -0.05] };

/** The camera's path: where it is and what it looks at, at each moment. Two keys at one moment are a step. */
const PATH: readonly Key[] = [
  { at: T.open, from: [GATE[0], GATE[1], 3.2], look: [GATE[0], GATE[1], 0] },
  { at: T.through, from: [-0.1, GATE[1] + 0.15, 0.1], look: [-0.1, GATE[1] + 0.15, -1] },
  { at: T.capsule, from: [0.6, GATE[1] + 0.3, CAPSULE[2] + 3.6], look: CAPSULE },
  { at: T.whip, from: [-0.5, GATE[1] - 0.2, CAPSULE[2] + 3.1], look: CAPSULE },
  { at: T.print, from: [-0.5, GATE[1] - 0.2, CAPSULE[2] + 2.6], look: CAPSULE },
  // The spin has settled on the recovery print, which fills the frame; from here the camera is over the desk.
  { at: T.print, from: over(PRINTS.recovery, fill(PRINTS.recovery.width)), look: over(PRINTS.recovery, 0), up: AWAY },
  { at: T.desk, ...DESK_VIEW },
  { at: T.toTrainer, ...DESK_VIEW },
  {
    at: T.trainer,
    from: over(PRINTS.trainer, fill(PRINTS.trainer.width * PRINTS.trainer.aspect)),
    look: over(PRINTS.trainer, 0),
    up: AWAY,
  },
  { at: T.sky, from: over(PRINTS.trainer, 0.3), look: over(PRINTS.trainer, 0), up: AWAY },
  {
    at: T.dip,
    from: onPrint(PRINTS.trainer, 0.2, 0.2, 0.05),
    look: onPrint(PRINTS.trainer, 0.2, 0.2, 0),
    up: AWAY,
  },
  { at: T.dip, from: [0.1, 0.6, 1.0], look: [0, 0.15, -0.3] },
  { at: T.tilt, from: [0.08, 0.62, 0.96], look: [0, 0.2, -0.3] },
  { at: T.moon, from: [0, 1.2, 0.6], look: MOON },
  {
    at: T.lander,
    from: [LANDER[0] + 0.8, LANDER[1] + 0.6, LANDER[2] + 6],
    look: [LANDER[0], LANDER[1] + 0.4, LANDER[2]],
  },
  { at: T.window, from: [LANDER[0] - 0.9, LANDER[1] + 1.2, LANDER[2] + 4.6], look: CABIN },
  { at: T.display, from: [DISPLAY[0], DISPLAY[1], DISPLAY[2] + 0.45], look: DISPLAY },
  { at: T.descent, from: [DISPLAY[0], DISPLAY[1], DISPLAY[2] + 0.3], look: DISPLAY },
  // The flight itself is worked out in `flight`; these two keys only mark where it starts and ends.
  { at: T.descent, from: overMoon(ARC.from, ARC.high), look: overMoon(ARC.from - 0.3, 0), up: UP },
  {
    at: T.flat,
    from: landed,
    look: [landed[0] + landedAhead[0], landed[1] + landedAhead[1], landed[2] + landedAhead[2]],
    up: landedUp,
  },
  {
    at: T.screen,
    from: landed,
    look: [landed[0] + landedAhead[0], landed[1] + landedAhead[1], landed[2] + landedAhead[2]],
    up: landedUp,
  },
  { at: T.screen, from: [SCREEN[0], 0.07, SCREEN[2]], look: SCREEN, up: AWAY },
  {
    at: T.control,
    from: over(PRINTS.control, fill(PRINTS.control.width * PRINTS.control.aspect) * 1.15),
    look: over(PRINTS.control, 0),
    up: AWAY,
  },
  { at: T.control + 1, from: over(PRINTS.control, 0.33), look: over(PRINTS.control, 0), up: AWAY },
  { at: T.home, from: [0.05, 0.7, 1.0], look: [0.05, 0, 0.1] },
  { at: T.face, from: over(PRINTS.after, 0.42), look: over(PRINTS.after, 0), up: AWAY },
  { at: T.end, from: [FACE[0], 0.2, FACE[2]], look: FACE, up: AWAY },
];

const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** 0 to 1 as `time` goes from `from` to `to`. */
const span = (time: number, from: number, to: number) => clamp((time - from) / (to - from));
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const mix = (a: number, b: number, x: number) => a + (b - a) * x;
const mixVec = (a: Vec, b: Vec, x: number): Vec => [mix(a[0], b[0], x), mix(a[1], b[1], x), mix(a[2], b[2], x)];

/** The camera at a moment: the key before it eased into the key after. */
function pose(time: number): { from: Vec; look: Vec; up: Vec } {
  let before = PATH[0] as Key;
  let after = before;
  for (const key of PATH) {
    if (key.at <= time) {
      before = key;
      after = key;
    } else {
      after = key;
      break;
    }
  }
  const x = after.at > before.at ? ease(span(time, before.at, after.at)) : 0;
  return {
    from: mixVec(before.from, after.from, x),
    look: mixVec(before.look, after.look, x),
    up: mixVec(before.up ?? UP, after.up ?? UP, x),
  };
}

/** The flight over the Moon, from high and fast to down and still. */
function flight(time: number): { from: Vec; look: Vec; up: Vec } {
  const x = 1 - (1 - span(time, T.descent, T.flat - 1)) ** 2;
  const angle = mix(ARC.from, ARC.to, x);
  const from = overMoon(angle, mix(ARC.high, ARC.low, x));
  const ahead: Vec = [0, Math.sin(angle), -Math.cos(angle)];
  // High up it looks down at the ground ahead; as it lands the look comes level with the horizon.
  const down = mix(0.55, 0, x);
  const radial: Vec = [0, Math.cos(angle), Math.sin(angle)];
  return {
    from,
    look: [
      from[0] + ahead[0] - radial[0] * down,
      from[1] + ahead[1] - radial[1] * down,
      from[2] + ahead[2] - radial[2] * down,
    ],
    up: radial,
  };
}

/** The spin that takes the capsule's blur onto the print: two turns of the lens, easing to rest. */
const TURNS = 4 * Math.PI;
const roll = (time: number) => TURNS * ease(span(time, T.whip, T.print));

/** What the card in front of the lens shows at a moment: washes of colour, and the drawn ring, pulse and line. */
function drawCard(c: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  c.clearRect(0, 0, w, h);
  const wash = (colour: string, alpha: number) => {
    if (alpha <= 0) return;
    c.globalAlpha = alpha;
    c.fillStyle = colour;
    c.fillRect(0, 0, w, h);
    c.globalAlpha = 1;
  };
  // Up into the trainer's white sky, then the dip to black, and out of it over the desk at night.
  wash("#f4f4f2", span(time, T.sky + 0.6, T.sky + 1.5) * (1 - span(time, T.dip - 0.5, T.dip)));
  wash("#000000", span(time, T.dip - 0.5, T.dip) * (1 - span(time, T.dip + 0.2, T.night)));
  // The display's green fills the lens, and clears over the Moon.
  wash("#3dff8a", span(time, T.glow, T.descent) * (1 - span(time, T.descent, T.descent + 0.9)));
  // The wall screen's grey, between the horizon and the print it is in.
  wash("#8d9296", span(time, T.screen - 0.8, T.screen) * (1 - span(time, T.screen, T.screen + 0.7)));

  // The drawing: a dark blue sheet over the flight, which clears to leave the line on the horizon.
  const sheet = span(time, T.drawing, T.ring) * (1 - span(time, T.flat + 1, T.horizon));
  wash("#06101f", sheet * 0.94);
  const ink = span(time, T.drawing + 0.4, T.ring) * (1 - span(time, T.horizon, T.horizon + 1));
  if (ink <= 0) return;
  const cx = w / 2;
  const cy = h * 0.42;
  const radius = w * 0.3;
  c.globalAlpha = ink;
  c.lineCap = "round";
  // Seconds of fuel left: 60 down to 30, the ring emptying with it.
  const left = mix(60, 30, span(time, T.ring, T.pulse));
  const open = ease(span(time, T.pulse, T.pulse + 1.2));
  const lie = ease(span(time, T.flat, T.flat + 1.5));
  const lineY = mix(cy, h * HORIZON, lie);
  if (open < 1) {
    c.strokeStyle = "rgba(160, 190, 230, 0.35)";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(cx, cy, radius, 0, Math.PI * 2);
    c.stroke();
  }
  // The lit line: the ring's arc, unrolled into a trace as it opens, each point easing from the one to the other.
  const points = 240;
  const beats = 150 / 60;
  c.strokeStyle = "#ff3b30";
  c.shadowColor = "#ff3b30";
  c.shadowBlur = 24;
  c.lineWidth = 7;
  c.beginPath();
  for (let i = 0; i <= points; i++) {
    const f = i / points;
    const angle = -Math.PI / 2 + f * Math.PI * 2 * (left / 60);
    const ringX = cx + radius * Math.cos(angle);
    const ringY = cy + radius * Math.sin(angle);
    const phase = (f * 3.2 - time * beats) % 1;
    const p = phase < 0 ? phase + 1 : phase;
    // One heartbeat: a small bump, a tall spike and its dip, then flat.
    const beat =
      p < 0.1
        ? Math.sin((p / 0.1) * Math.PI) * 0.12
        : p < 0.2
          ? 0
          : p < 0.26
            ? ((p - 0.2) / 0.06) * 1
            : p < 0.32
              ? 1 - ((p - 0.26) / 0.06) * 1.35
              : p < 0.36
                ? -0.35 + ((p - 0.32) / 0.04) * 0.35
                : 0;
    const traceX = mix(-0.02 * w, 1.02 * w, f);
    const traceY = lineY - beat * h * 0.09 * (1 - lie);
    const x = mix(ringX, traceX, open);
    const y = mix(ringY, traceY, open);
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.stroke();
  c.shadowBlur = 0;
  c.fillStyle = "#e9eef5";
  c.textAlign = "center";
  if (open < 1) {
    c.globalAlpha = ink * (1 - open);
    c.font = `700 ${Math.round(w * 0.2)}px "JetBrains Mono", monospace`;
    c.fillText(String(Math.round(left)), cx, cy + w * 0.07);
    c.font = `500 ${Math.round(w * 0.04)}px "JetBrains Mono", monospace`;
    c.fillText("SECONDS OF FUEL", cx, cy + radius + w * 0.12);
  }
  const bpm = span(time, T.pulse + 1, T.pulse + 1.6) * (1 - span(time, T.flat, T.flat + 0.8));
  if (bpm > 0) {
    c.globalAlpha = ink * bpm;
    c.font = `700 ${Math.round(w * 0.16)}px "JetBrains Mono", monospace`;
    c.fillText("150", cx, cy - h * 0.14);
    c.font = `500 ${Math.round(w * 0.04)}px "JetBrains Mono", monospace`;
    c.fillText("BEATS A MINUTE", cx, cy - h * 0.14 + w * 0.07);
  }
  c.globalAlpha = 1;
}

/** The computer's display: the program alarm, blinking. */
function drawDisplay(c: CanvasRenderingContext2D, w: number, h: number, time: number): void {
  c.fillStyle = "#020a05";
  c.fillRect(0, 0, w, h);
  const on = Math.floor(time * 3) % 2 === 0 || time < T.display;
  c.fillStyle = "#3dff8a";
  c.shadowColor = "#3dff8a";
  c.shadowBlur = 18;
  c.textAlign = "center";
  c.font = `500 ${Math.round(w * 0.11)}px "JetBrains Mono", monospace`;
  c.fillText("PROG", w / 2, h * 0.36);
  if (on) {
    c.font = `700 ${Math.round(w * 0.3)}px "JetBrains Mono", monospace`;
    c.fillText(time < T.alarm ? "1202" : "1201", w / 2, h * 0.56);
  }
  c.shadowBlur = 0;
}

/** Builds the world once, and returns what sets it for a moment of the film. */
export const world: ThreeSetupFunction = ({ scene, camera, THREE, width, height, texture }) => {
  const aspect = width / height;
  camera.fov = FOV;
  camera.near = 0.01;
  camera.far = 2000;
  camera.updateProjectionMatrix();
  scene.add(camera);
  scene.background = new THREE.Color("#030406");

  const sun = new THREE.DirectionalLight("#ffffff", 2.4);
  sun.position.set(30, 60, 40);
  scene.add(sun, new THREE.AmbientLight("#8090a8", 0.5));
  const lamp = new THREE.PointLight("#ffd9a0", 1.6, 4, 1.5);
  lamp.position.set(-0.3, 0.9, 0.1);
  scene.add(lamp);

  // Stars, all round.
  const starPlaces: number[] = [];
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 1500; i++) {
    const a = random() * Math.PI * 2;
    const y = random() * 2 - 1;
    const r = Math.sqrt(1 - y * y);
    starPlaces.push(Math.cos(a) * r * 800, 100 + y * 800, Math.sin(a) * r * 800);
  }
  const starShape = new THREE.BufferGeometry();
  starShape.setAttribute("position", new THREE.Float32BufferAttribute(starPlaces, 3));
  scene.add(
    new THREE.Points(starShape, new THREE.PointsMaterial({ color: "#cfd8e6", size: 1.6, sizeAttenuation: false })),
  );

  // 1. The helmet portrait, standing in the dark; it thins as the lens passes through its visor.
  const gate = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2.5),
    new THREE.MeshBasicMaterial({ map: texture("asset:helmet"), transparent: true }),
  );
  gate.position.set(...GATE);
  scene.add(gate);

  // 2. The capsule: a dark cabin cone with its nose, on the white adapter, and the thruster that stuck.
  const capsule = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: "#23262b", roughness: 0.55, metalness: 0.4 });
  const white = new THREE.MeshStandardMaterial({ color: "#e4e2dc", roughness: 0.7 });
  const cabin = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 1.05, 1.5, 40), dark);
  cabin.position.y = 0.75;
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.7, 32), dark);
  nose.position.y = 1.85;
  const adapter = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.4, 1.1, 40), white);
  adapter.position.y = -0.55;
  const jet = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.8, 16),
    new THREE.MeshBasicMaterial({ color: "#ff3b30", transparent: true, opacity: 0.85 }),
  );
  jet.position.set(1.62, -0.4, 0);
  jet.rotation.z = Math.PI / 2;
  const thruster = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.14, 0.14),
    new THREE.MeshBasicMaterial({ color: "#ff3b30" }),
  );
  thruster.position.set(1.24, -0.4, 0);
  capsule.add(cabin, nose, adapter, jet, thruster);
  capsule.position.set(...CAPSULE);
  capsule.scale.setScalar(0.34);
  scene.add(capsule);

  // The desk, and the prints lying on it.
  const desk = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 5),
    new THREE.MeshStandardMaterial({ color: "#4a3423", roughness: 0.85 }),
  );
  desk.rotation.x = -Math.PI / 2;
  scene.add(desk);
  const prints = Object.values(PRINTS).map((print: Print, i) => {
    const sheet = new THREE.Group();
    const paper = new THREE.Mesh(
      new THREE.PlaneGeometry(print.width * 1.07, print.width * print.aspect + print.width * 0.07),
      new THREE.MeshStandardMaterial({ color: "#efe9dc", roughness: 0.9 }),
    );
    const picture = new THREE.Mesh(
      new THREE.PlaneGeometry(print.width, print.width * print.aspect),
      new THREE.MeshBasicMaterial({ map: texture(print.asset) }),
    );
    picture.position.z = 0.0004;
    sheet.add(paper, picture);
    sheet.rotation.set(-Math.PI / 2, 0, print.turn);
    sheet.position.set(print.x, 0.001 + i * 0.0002, print.z);
    scene.add(sheet);
    return sheet;
  });
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(0.11, 48),
    new THREE.MeshBasicMaterial({ color: "#ffe2b0", transparent: true }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0.55, 0.002, -0.5);
  scene.add(glow);

  // A drawn sheet of canvas, kept as a texture: `draw` paints it for a moment.
  const sheetOf = (w: number, h: number) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext("2d") as CanvasRenderingContext2D;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return { context, map, w, h };
  };
  /** A line of type as a picture, for a label that travels with what it names. */
  const label = (text: string, size: number, colour = "#ffffff") => {
    const drawn = sheetOf(1024, 128);
    drawn.context.font = `600 64px "JetBrains Mono", monospace`;
    drawn.context.fillStyle = colour;
    drawn.context.textAlign = "center";
    drawn.context.textBaseline = "middle";
    drawn.context.fillText(text, 512, 64);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: drawn.map, transparent: true, depthTest: false }));
    sprite.scale.set(size, size / 8, 1);
    scene.add(sprite);
    return sprite;
  };

  // 5. The year, standing behind the desk.
  const yearSheet = sheetOf(1024, 512);
  yearSheet.context.font = `700 400px "Oswald", "Arial Narrow", sans-serif`;
  yearSheet.context.textAlign = "center";
  yearSheet.context.textBaseline = "middle";
  yearSheet.context.shadowColor = "#ff2a20";
  yearSheet.context.shadowBlur = 60;
  yearSheet.context.fillStyle = "#ff3b30";
  yearSheet.context.fillText("1969", 512, 270);
  const year = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.55),
    new THREE.MeshBasicMaterial({ map: yearSheet.map, transparent: true, depthWrite: false }),
  );
  year.position.set(0, 0.35, -2);
  scene.add(year);

  // 6. The Moon, and the lander in front of it: descent stage, legs, and the ascent stage that lifts off it.
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(MOON_RADIUS, 96, 64),
    new THREE.MeshStandardMaterial({ map: texture("asset:moon"), roughness: 1 }),
  );
  moon.position.set(...MOON);
  scene.add(moon);
  const lander = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: "#b98a2e", roughness: 0.5, metalness: 0.6 });
  const grey = new THREE.MeshStandardMaterial({ color: "#9a9ea6", roughness: 0.6, metalness: 0.3 });
  const stage = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.7, 8), gold);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.42, 0.5, 24), dark);
  bell.position.y = -0.6;
  const legs = [0, 1, 2, 3].map((i) => {
    const leg = new THREE.Group();
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 8), grey);
    strut.position.set(0.55, -0.45, 0);
    strut.rotation.z = 0.7;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 20), grey);
    pad.position.set(1.05, -1.02, 0);
    leg.add(strut, pad);
    leg.rotation.y = Math.PI / 4 + (i * Math.PI) / 2;
    lander.add(leg);
    return leg;
  });
  const ascent = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.95, 1.0), grey);
  const pane = new THREE.Shape();
  pane.moveTo(-0.2, 0.18);
  pane.lineTo(0.2, 0.18);
  pane.lineTo(0.02, -0.18);
  pane.closePath();
  const paneLook = new THREE.MeshBasicMaterial({ color: "#05070a" });
  const left = new THREE.Mesh(new THREE.ShapeGeometry(pane), paneLook);
  left.position.set(-0.3, 0.1, 0.502);
  const right = new THREE.Mesh(new THREE.ShapeGeometry(pane), paneLook);
  right.position.set(0.3, 0.1, 0.502);
  right.scale.x = -1;
  ascent.add(body, left, right);
  lander.add(stage, bell, ascent);
  lander.position.set(...LANDER);
  scene.add(lander);
  // 7. Inside the cabin: the dark, and the display.
  const inside = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 24, 16),
    new THREE.MeshBasicMaterial({ color: "#000000", side: THREE.BackSide }),
  );
  inside.position.set(...CABIN);
  const displaySheet = sheetOf(384, 680);
  const display = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.354),
    new THREE.MeshBasicMaterial({ map: displaySheet.map }),
  );
  display.position.set(...DISPLAY);
  scene.add(inside, display);

  // In front of the lens: the recovery print the spin settles on, and the card of washes and drawings.
  const cardHeight = 2 * HALF;
  const print = new THREE.Mesh(
    new THREE.PlaneGeometry(cardHeight, cardHeight),
    new THREE.MeshBasicMaterial({ map: texture(PRINTS.recovery.asset), transparent: true, depthTest: false }),
  );
  print.position.z = -1;
  print.renderOrder = 10;
  const cardSheet = sheetOf(540, 960);
  const card = new THREE.Mesh(
    new THREE.PlaneGeometry(cardHeight * aspect, cardHeight),
    new THREE.MeshBasicMaterial({ map: cardSheet.map, transparent: true, depthTest: false }),
  );
  card.position.z = -0.99;
  card.renderOrder = 11;
  camera.add(print, card);

  const stuck = label("[ THRUSTER 8 STUCK OPEN ]", 1.25);
  const ejected = label("[ EJECTED ]", 0.2, "#ff3b30");
  const computer = label("[ GUIDANCE COMPUTER ]", 2.2);
  const boulders = label("[ BOULDER FIELD ]", 1.4);

  return ({ time }: { time: number }) => {
    const flying = time >= T.descent && time < T.flat;
    const at = flying ? flight(time) : pose(time);
    camera.position.set(...at.from);
    camera.up.set(...at.up);
    camera.lookAt(...at.look);
    camera.rotateZ(roll(time));

    gate.material.opacity = 1 - span(time, T.through - 1, T.through);
    gate.visible = time < T.through;

    // The capsule turns faster and faster, about an axis that is not quite its own.
    const spun = Math.min(time, T.print);
    capsule.rotation.set(0.5 + spun * 0.2, 0, 0.9 + 0.11 * spun * spun);
    capsule.visible = time < T.print;
    jet.scale.y = 0.8 + 0.3 * Math.sin(time * 40);
    stuck.position.set(CAPSULE[0], CAPSULE[1] - 0.95, CAPSULE[2]);
    stuck.material.opacity = span(time, T.capsule + 0.5, T.capsule + 1) * (1 - span(time, T.whip - 0.6, T.whip));

    print.material.opacity = span(time, T.whip + 0.3, T.whip + 0.9);
    print.visible = time >= T.whip && time < T.print;
    print.rotation.z = roll(time) - TURNS;

    // The desk by day, and after the dip by night; the day comes back when the film comes home.
    const night = span(time, T.dip - 0.1, T.dip) * (1 - span(time, T.control, T.home));
    lamp.intensity = mix(1.6, 0.9, night);
    lamp.color.set(night > 0.5 ? "#ffc27a" : "#ffd9a0");
    desk.visible = time >= T.print && (time < T.lander || time >= T.screen);
    for (const sheet of prints) sheet.visible = desk.visible;
    glow.visible = desk.visible;
    glow.material.opacity = night;
    ejected.position.set(PRINTS.trainer.x + 0.02, 0.02, PRINTS.trainer.z + 0.07);
    ejected.material.opacity = span(time, T.trainer + 1, T.trainer + 1.3) * (1 - span(time, T.sky + 0.5, T.sky + 1));

    year.material.opacity = span(time, T.year, T.year + 1) * (1 - span(time, T.tilt + 0.5, T.tilt + 2));
    year.position.y = mix(0.1, 0.35, ease(span(time, T.year, T.year + 1.4)));
    year.visible = time >= T.year && time < T.moon;

    // The lander comes apart: the ascent stage lifts, the legs swing out, the engine drops.
    const apart = ease(span(time, T.apart, T.apart + 2));
    ascent.position.y = 0.55 + 0.9 * apart;
    bell.position.y = -0.6 - 0.5 * apart;
    for (const leg of legs)
      leg.position.set(Math.cos(-leg.rotation.y) * 0.5 * apart, 0, Math.sin(-leg.rotation.y) * 0.5 * apart);
    lander.visible = time < T.descent;
    inside.visible = time >= T.window && time < T.descent;
    display.visible = inside.visible;
    computer.position.set(CABIN[0], CABIN[1] + 0.85, CABIN[2]);
    computer.material.opacity = span(time, T.apart + 1.6, T.apart + 2.2) * (1 - span(time, T.window, T.window + 0.8));
    drawDisplay(displaySheet.context, displaySheet.w, displaySheet.h, time);
    displaySheet.map.needsUpdate = true;

    const ground = overMoon(ARC.to + 0.12, 0.05);
    boulders.position.set(...ground);
    boulders.material.opacity =
      span(time, T.descent + 2.2, T.descent + 2.8) * (1 - span(time, T.drawing - 0.6, T.drawing));

    drawCard(cardSheet.context, cardSheet.w, cardSheet.h, time);
    cardSheet.map.needsUpdate = true;
  };
};

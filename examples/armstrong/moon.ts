// The film's third chapter, all of it on the desk. The year goes out; under it lies a print of the Moon, and the
// lens comes down on it as its disc lifts off the paper. Beside it is the photograph of the lander in orbit: the
// lander stands up out of its print, is named, and the lens goes in at its hull, through a hole cut there. Behind
// the hole, in the dark, is the computer's display, showing an alarm.
import type { ThreeSetupFunction } from "@uberscene/kit";

import { D } from "./desk";
import { follow, type Key, ramp, type Shot, type Vec } from "./lens";
import { cutOut, LAMP_AT, LIGHT, PRINTS, type Room } from "./set";

/** The moments of the chapter, in seconds of the film. */
export const M = {
  start: D.end,
  moon: D.end + 1.9,
  lift: D.end + 1.6,
  eagle: D.end + 4.2,
  stand: D.end + 4.2,
  level: D.end + 6.5,
  dive: D.end + 7.1,
  panel: D.end + 8.8,
  again: D.end + 10.6,
  end: D.end + 12,
} as const;

const FOV = 40;
const UP: Vec = [0, 1, 0];
const MOON = PRINTS.fullmoon;
const EAGLE = PRINTS.eagle;
/** How high the Moon's disc and the lander rise off their prints, how far they stand up, and how much they grow. */
const DISC = { rise: 0.13, stand: 1.3, grow: 0.12 } as const;
const CRAFT = { rise: 0.15, stand: Math.PI / 2 - 0.04, grow: 0.1 } as const;

/** The middle of the hole in the lander's hull, once it stands. */
const HULL: Vec = (() => {
  const corners = EAGLE.hole;
  const u = corners.reduce((sum, corner) => sum + corner[0], 0) / corners.length - 0.5;
  const v = corners.reduce((sum, corner) => sum + corner[1], 0) / corners.length - 0.5;
  const size = EAGLE.width * (1 + CRAFT.grow);
  return [
    EAGLE.x + u * size,
    0.008 + CRAFT.rise - v * size * EAGLE.aspect * Math.sin(CRAFT.stand),
    EAGLE.z + v * size * EAGLE.aspect * Math.cos(CRAFT.stand),
  ];
})();
/** Where the lens waits before it goes in, and the line it then flies: through the hole and on into the dark. */
const BEFORE: Vec = [HULL[0] - 0.012, HULL[1] + 0.012, EAGLE.z + 0.44];
const along = (far: number): Vec => {
  const line = [HULL[0] - BEFORE[0], HULL[1] - BEFORE[1], HULL[2] - BEFORE[2]] as const;
  const length = Math.hypot(...line);
  return [
    BEFORE[0] + (line[0] / length) * far,
    BEFORE[1] + (line[1] / length) * far,
    BEFORE[2] + (line[2] / length) * far,
  ];
};
/** The cabin: the display hangs in the dark behind the lander, on that line, so it shows through the hole. */
const DISPLAY: Vec = along(2.5);

/** The middle of the row of figures the alarm shows in. */
const ALARM: Vec = [DISPLAY[0] + 0.048, DISPLAY[1] + 0.009, DISPLAY[2]];
/** The middle of the hole in that row's first figure. */
export const HOLE: Vec = [DISPLAY[0] + (591 / 1024 - 0.5) * 0.2, DISPLAY[1] + (0.5 - 338 / 768) * 0.15, DISPLAY[2]];
/** Where the lens is when the chapter ends, and what it looks at. */
export const LAST = { from: [ALARM[0] + 0.01, ALARM[1] + 0.012, ALARM[2] + 0.3] as Vec, focus: ALARM };

const PATH: readonly Key[] = [
  { at: M.start, from: [0.0, 0.33, 0.7], focus: [0.02, 0.4, -1.25], up: UP, aperture: 0.012, fov: FOV },
  {
    at: M.moon,
    from: [MOON.x - 0.03, 0.42, MOON.z + 0.38],
    focus: [MOON.x, 0.01, MOON.z],
    up: UP,
    aperture: 0.008,
    fov: FOV,
  },
  {
    at: M.moon + 1.5,
    from: [MOON.x - 0.07, 0.2, MOON.z + 0.56],
    focus: [MOON.x, DISC.rise, MOON.z],
    up: UP,
    aperture: 0.008,
    fov: FOV,
  },
  {
    at: M.eagle,
    from: [EAGLE.x + 0.05, 0.37, EAGLE.z + 0.42],
    focus: [EAGLE.x, 0.01, EAGLE.z],
    up: UP,
    aperture: 0.008,
    fov: FOV,
  },
  {
    at: M.level,
    from: [EAGLE.x - 0.07, 0.19, EAGLE.z + 0.58],
    focus: [EAGLE.x, CRAFT.rise, EAGLE.z],
    up: UP,
    aperture: 0.01,
    fov: FOV,
  },
  { at: M.dive, from: BEFORE, focus: HULL, up: UP, aperture: 0.006, fov: FOV },
  { at: M.panel, from: along(1.9), focus: DISPLAY, up: UP, aperture: 0.006, fov: FOV },
  { at: M.end, from: LAST.from, focus: LAST.focus, up: UP, aperture: 0.004, fov: FOV },
];

export function shotAt(time: number): Shot {
  return follow(PATH, time);
}

/** The lander's middle, once it has left its print. */
export function landerAt(time: number): Vec {
  return [EAGLE.x, 0.008 + CRAFT.rise * ramp(time, M.stand, M.stand + 1.3), EAGLE.z];
}

const LIT = "#ffe2b0";
const UNLIT = "#140d05";

/** A figure of the display, as seven strokes. */
const STROKES: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abged",
  "5": "afgcd",
  "9": "abcdfg",
  "+": "",
};

/** The computer's display and keyboard: its warning lamps on the left, its lit figures on the right. */
function display(alarm: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 768;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("no 2d canvas");
  pen.fillStyle = "#000000";
  pen.fillRect(0, 0, 1024, 768);
  // The lamps: two columns of small windows, one lit.
  const lamps = ["UPLINK", "TEMP", "NO ATT", "GIMBAL", "STBY", "PROG", "KEY REL", "RESTART", "OPR ERR", "TRACKER"];
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.font = "600 26px 'JetBrains Mono', monospace";
  lamps.forEach((name, i) => {
    const [x, y] = [70 + (i % 2) * 200, 110 + Math.floor(i / 2) * 120];
    const lit = name === "PROG";
    pen.fillStyle = lit ? "#ffb21e" : "#191a17";
    pen.fillRect(x, y, 180, 96);
    pen.fillStyle = lit ? "#2a1800" : "#3a3b36";
    pen.fillText(name, x + 90, y + 50);
  });
  // The figures: a black window, the words over each register lit.
  pen.fillStyle = "#050302";
  pen.fillRect(520, 70, 440, 630);
  const figure = (char: string, x: number, y: number, tall: number) => {
    const wide = tall * 0.5;
    const thick = tall * 0.11;
    const strokes = STROKES[char] ?? "";
    const bar = (name: string, bx: number, by: number, w: number, h: number) => {
      pen.fillStyle = strokes.includes(name) ? LIT : UNLIT;
      pen.fillRect(x + bx, y + by, w, h);
    };
    bar("a", thick, 0, wide - thick * 2, thick);
    bar("b", wide - thick, thick, thick, tall / 2 - thick * 1.5);
    bar("c", wide - thick, tall / 2 + thick / 2, thick, tall / 2 - thick * 1.5);
    bar("d", thick, tall - thick, wide - thick * 2, thick);
    bar("e", 0, tall / 2 + thick / 2, thick, tall / 2 - thick * 1.5);
    bar("f", 0, thick, thick, tall / 2 - thick * 1.5);
    bar("g", thick, tall / 2 - thick / 2, wide - thick * 2, thick);
  };
  const row = (text: string, x: number, y: number, tall: number) => {
    [...text].forEach((char, i) => {
      figure(char, x + i * tall * 0.68, y, tall);
    });
  };
  pen.fillStyle = LIT;
  pen.font = "600 24px 'JetBrains Mono', monospace";
  pen.fillText("VERB", 610, 100);
  pen.fillText("NOUN", 850, 100);
  row("05", 570, 124, 84);
  row("09", 810, 124, 84);
  pen.fillRect(560, 244, 360, 5);
  row(alarm, 560, 276, 124);
  pen.fillRect(560, 430, 360, 5);
  row("00000", 560, 456, 96);
  row("00000", 560, 580, 96);
  // The first figure's middle is a hole right through the display: what is behind it can be seen, and gone into.
  pen.clearRect(560 + 14, 276 + 14, 62 - 28, 124 - 28);
  return canvas;
}

/** The chapter's part of the room, and what it does at each moment. */
export function moon(setup: Parameters<ThreeSetupFunction>[0], made: Room): (time: number) => void {
  const { scene, THREE } = setup;

  const disc = cutOut(setup, made, "fullmoon");
  const craft = cutOut(setup, made, "eagle");

  // The display, in the dark behind the lander: a lit face, and the amber of its lamp on the panel round it.
  const faces = [display("01202"), display("01201")].map((canvas) => {
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  });
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.15),
    new THREE.MeshBasicMaterial({ map: faces[0], alphaTest: 0.5, fog: false, toneMapped: false }),
  );
  face.position.set(...DISPLAY);
  face.visible = false;
  // The panel the display sits in, with its bezel, open behind the display so the hole goes right through.
  const panel = document.createElement("canvas");
  panel.width = 1600;
  panel.height = 1200;
  const pen = panel.getContext("2d");
  if (pen) {
    pen.fillStyle = "#3a3e42";
    pen.fillRect(0, 0, 1600, 1200);
    pen.fillStyle = "#8a9088";
    pen.fillRect(800 - 130, 600 - 105, 260, 210);
    pen.clearRect(800 - 90, 600 - 65, 180, 130);
  }
  const panelMap = new THREE.CanvasTexture(panel);
  panelMap.colorSpace = THREE.SRGBColorSpace;
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 1.2),
    new THREE.MeshStandardMaterial({ map: panelMap, alphaTest: 0.5, roughness: 0.6, metalness: 0.5, fog: false }),
  );
  wall.position.set(DISPLAY[0], DISPLAY[1], DISPLAY[2] - 0.004);
  const lamp = new THREE.PointLight("#ffb21e", 0, 1.2, 2);
  lamp.position.set(DISPLAY[0] - 0.1, DISPLAY[1] + 0.02, DISPLAY[2] + 0.12);
  const glow = new THREE.PointLight(LIT, 0, 1.2, 2);
  glow.position.set(DISPLAY[0] + 0.08, DISPLAY[1], DISPLAY[2] + 0.12);
  const cabin = new THREE.Group();
  cabin.add(wall, lamp, glow);
  cabin.visible = false;
  scene.add(face, cabin);

  return (time) => {
    const shot = shotAt(time);
    // The lens is inside once it is past the paper the lander is cut from.
    const inside = time > M.dive && shot.from[2] < EAGLE.z - 0.01;
    // The lamp is turned to the far end of the desk, where these prints lie; it goes out as the lens goes in.
    const turned = ramp(time, M.start + 0.2, M.moon);
    const out = ramp(time, M.dive + 0.2, M.dive + 0.9);
    made.key.target.position.set(
      LAMP_AT[0] + (0.3 - LAMP_AT[0]) * turned,
      0,
      LAMP_AT[2] + (-0.55 - LAMP_AT[2]) * turned,
    );
    made.key.intensity = LIGHT.key * (0.5 + 0.9 * turned) * (1 - out);
    made.fill.intensity = LIGHT.fill * 2.4 * (1 - out);
    made.rim.intensity = 0;
    made.studio(inside ? 0.25 : 0.55 - 0.3 * out);

    // The Moon's disc leaves its print and stands up to the lens, turning a little, as the Moon does.
    const risen = ramp(time, M.lift, M.lift + 1.4);
    disc.lift(time >= M.lift && !inside);
    disc.cut.position.set(MOON.x, 0.006 + DISC.rise * risen, MOON.z);
    disc.cut.scale.setScalar(1 + risen * DISC.grow);
    disc.cut.rotation.set(risen * DISC.stand, MOON.turn * (1 - risen), 0.05 * Math.sin((time - M.lift) * 0.8), "YXZ");

    // The lander stands up out of its own: it sways as it comes, and is still by the time the lens goes in.
    const stood = ramp(time, M.stand, M.stand + 1.3);
    const still = 1 - ramp(time, M.level - 1, M.dive);
    const at = landerAt(time);
    craft.lift(time >= M.stand && !inside);
    craft.cut.position.set(at[0], at[1], at[2]);
    craft.cut.scale.setScalar(1 + stood * CRAFT.grow);
    craft.cut.rotation.set(
      stood * CRAFT.stand,
      EAGLE.turn * (1 - stood),
      stood * still * 0.16 * Math.sin((time - M.stand) * 1.9),
      "YXZ",
    );

    // The display is lit from before the lens goes in, so it shows in the hole; the cabin is there once it is in.
    const since = time - (M.dive - 0.4);
    const on = since < 0 ? 0 : since < 0.08 ? 0.6 : since < 0.14 ? 0.1 : 1;
    face.visible = since >= 0 && time < M.end + 2;
    cabin.visible = inside && time < M.end + 2;
    face.material.map = time < M.again ? faces[0] : faces[1];
    const changed = time >= M.again && time < M.again + 0.08;
    face.material.color.setScalar(changed ? 0.15 : on);
    const blink = Math.floor(since * 2.5) % 2 === 0 ? 1 : 0.35;
    lamp.intensity = on * blink * 0.012;
    glow.intensity = on * 0.006;
    made.frame(shot, time);
  };
}

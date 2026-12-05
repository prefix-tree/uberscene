// The film's third chapter: the year goes out and what is behind it, far past the desk, is the Moon. The lens leaves
// the desk for it; the lander drifts in before it and comes apart to be named; the lens goes in at its hull, and
// inside is the computer's display, showing an alarm.
import type { ThreeSetupFunction } from "@uberscene/kit";

import { D } from "./desk";
import { follow, type Key, ramp, type Shot, type Vec } from "./lens";
import { LIGHT, type Room, stars } from "./set";

/** The moments of the chapter, in seconds of the film. */
export const M = {
  start: D.end,
  moon: D.end + 2.4,
  lander: D.end + 4.4,
  apart: D.end + 5.2,
  whole: D.end + 7.4,
  dive: D.end + 7.8,
  cover: D.end + 8.7,
  panel: D.end + 9,
  again: D.end + 10.6,
  end: D.end + 12,
} as const;

const FOV = 40;
const UP: Vec = [0, 1, 0];
/** Where the lander hangs, and how tall it is. */
const LANDER: Vec = [0.35, 1.0, -3.4];
const TALL = 0.5;
/** The Moon, far behind the lander. */
const MOON: Vec = [-0.6, 2.3, -15];
/** The cabin: a place of its own, far from the desk, where the display is. */
const DISPLAY: Vec = [6, 0, -6];

/** The middle of the row of figures the alarm shows in. */
const ALARM: Vec = [DISPLAY[0] + 0.048, DISPLAY[1] + 0.009, DISPLAY[2]];
/** The middle of the hole in that row's first figure. */
export const HOLE: Vec = [DISPLAY[0] + (591 / 1024 - 0.5) * 0.2, DISPLAY[1] + (0.5 - 338 / 768) * 0.15, DISPLAY[2]];
/** Where the lens is when the chapter ends, and what it looks at. */
export const LAST = { from: [ALARM[0] + 0.01, ALARM[1] + 0.012, ALARM[2] + 0.3] as Vec, focus: ALARM };

const PATH: readonly Key[] = [
  { at: M.start, from: [0.0, 0.33, 0.7], focus: [0.02, 0.4, -1.25], up: UP, aperture: 0.012, fov: FOV },
  { at: M.moon, from: [0.06, 0.52, -0.7], focus: [-0.1, 1.1, -5], up: UP, aperture: 0.012, fov: FOV },
  { at: M.lander, from: [-0.05, 0.84, -1.75], focus: LANDER, up: UP, aperture: 0.014, fov: FOV },
  { at: M.whole, from: [0.8, 0.92, -1.95], focus: LANDER, up: UP, aperture: 0.014, fov: FOV },
  {
    at: M.cover,
    from: [LANDER[0] + 0.03, LANDER[1] + 0.1, LANDER[2] + 0.1],
    focus: LANDER,
    up: UP,
    aperture: 0.004,
    fov: FOV,
  },
  // In the dark of the hull, the lens is put before the computer's display.
  {
    at: M.cover,
    from: [DISPLAY[0] - 0.05, DISPLAY[1] + 0.03, DISPLAY[2] + 0.62],
    focus: DISPLAY,
    up: UP,
    aperture: 0.006,
    fov: FOV,
  },
  {
    at: M.end,
    from: LAST.from,
    focus: LAST.focus,
    up: UP,
    aperture: 0.004,
    fov: FOV,
  },
];

export function shotAt(time: number): Shot {
  return follow(PATH, time);
}

export function landerAt(): Vec {
  return LANDER;
}

/** A figure of the display, as seven strokes. */
const STROKES: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abged",
  "5": "afgcd",
  "9": "abcdfg",
  "+": "",
};

/** The computer's display and keyboard: its warning lamps on the left, its green figures on the right. */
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
  // The figures: a black window, the words over each register in green.
  pen.fillStyle = "#020503";
  pen.fillRect(520, 70, 440, 630);
  const figure = (char: string, x: number, y: number, tall: number) => {
    const wide = tall * 0.5;
    const thick = tall * 0.11;
    const strokes = STROKES[char] ?? "";
    const bar = (name: string, bx: number, by: number, w: number, h: number) => {
      pen.fillStyle = strokes.includes(name) ? "#3dff7a" : "#06140a";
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
  pen.fillStyle = "#3dff7a";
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
  const { scene, THREE, texture, model } = setup;

  const sky = stars(THREE, 17);
  scene.add(sky);

  // The Moon, lit from the right, as it was that July: a little over half.
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 96, 64),
    new THREE.MeshStandardMaterial({ map: texture("asset:moon"), roughness: 1, metalness: 0, fog: false }),
  );
  ball.position.set(...MOON);
  ball.rotation.y = -1.9;
  ball.visible = false;
  scene.add(ball);
  const sun = new THREE.DirectionalLight("#fff4e6", 0);
  sun.position.set(6, 3, 2);
  scene.add(sun);

  // The lander: NASA's model, its parts kept by the group they were built in, so it can come apart.
  const craft = new THREE.Group();
  craft.position.set(...LANDER);
  craft.visible = false;
  scene.add(craft);
  const parts: {
    part: { position: { copy(v: unknown): unknown; addScaledVector(v: unknown, k: number): unknown } };
    home: unknown;
    out: unknown;
  }[] = [];
  void setup.hold(model("asset:lander.glb")).then((file) => {
    const body = file.scene;
    const box = new THREE.Box3().setFromObject(body);
    const size = box.getSize(new THREE.Vector3());
    const middle = box.getCenter(new THREE.Vector3());
    body.position.sub(middle);
    craft.add(body);
    craft.scale.setScalar(TALL / Math.max(size.x, size.y, size.z));
    // Each group of parts leaves along the line from the craft's middle to its own.
    const groups = new Map<string, { box: unknown; members: unknown[] }>();
    // biome-ignore lint/suspicious/noExplicitAny: three.js objects are untyped in a film file.
    body.traverse((part: any) => {
      if (!part.isMesh) return;
      part.material.fog = false;
      // The file's surfaces are one dull plastic; the craft was foil and thin aluminium.
      part.material.metalness = 0.82;
      part.material.roughness = 0.34;
      part.material.envMapIntensity = 2.2;
      const name = /^group\d+/.exec(part.name)?.[0] ?? part.name;
      const group = groups.get(name) ?? { box: new THREE.Box3(), members: [] as unknown[] };
      // biome-ignore lint/suspicious/noExplicitAny: three.js objects are untyped in a film file.
      (group.box as any).expandByObject(part);
      group.members.push(part);
      groups.set(name, group);
    });
    const reach = Math.max(size.x, size.y, size.z);
    for (const group of groups.values()) {
      // biome-ignore lint/suspicious/noExplicitAny: three.js objects are untyped in a film file.
      const out = (group.box as any).getCenter(new THREE.Vector3()).sub(middle);
      const far = out.length() / reach;
      out.normalize().multiplyScalar(reach * (0.1 + far * 0.28));
      // biome-ignore lint/suspicious/noExplicitAny: three.js objects are untyped in a film file.
      for (const part of group.members as any[]) parts.push({ part, home: part.position.clone(), out });
    }
  });

  // The display, in a dark cabin of its own: a panel with a lit face, and the amber of its lamp on the dark.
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
  const glow = new THREE.PointLight("#3dff7a", 0, 1.2, 2);
  glow.position.set(DISPLAY[0] + 0.08, DISPLAY[1], DISPLAY[2] + 0.12);
  const cabin = new THREE.Group();
  cabin.add(face, wall, lamp, glow);
  cabin.visible = false;
  scene.add(cabin);

  return (time) => {
    const shot = shotAt(time);
    const inside = time >= M.cover;
    const out = ramp(time, M.start + 0.4, M.moon);
    // The desk's lamp falls behind; the sun is the light out here.
    made.key.intensity = LIGHT.key * 0.5 * (1 - out);
    made.fill.intensity = LIGHT.fill * 2.4 * (1 - out);
    made.rim.intensity = 0;
    made.studio(inside ? 0.25 : 0.55);
    sun.intensity = inside ? 0 : out * 3.2;
    sky.material.opacity = inside ? 0 : out * 0.9;
    ball.visible = !inside;
    craft.visible = !inside && time > M.start + 1;
    // Once the lens has gone through the display, the cabin is behind it for good.
    cabin.visible = inside && time < M.end + 2;

    // The lander drifts in from the right and turns slowly; its parts leave and come home.
    const arrive = ramp(time, M.moon - 0.6, M.lander + 0.4);
    craft.position.set(LANDER[0] + (1 - arrive) * 1.6, LANDER[1] - (1 - arrive) * 0.3, LANDER[2]);
    craft.rotation.set(0.12, 0.6 + time * 0.22, -0.08);
    const apart = ramp(time, M.apart, M.apart + 0.9) * (1 - ramp(time, M.whole - 0.9, M.whole));
    for (const { part, home, out: away } of parts) {
      part.position.copy(home);
      part.position.addScaledVector(away, apart);
    }

    // Inside: the display comes on with a flicker, its lamp blinks, and the alarm changes.
    const since = time - M.cover;
    const on = since < 0.12 ? 0 : since < 0.2 ? 0.6 : since < 0.26 ? 0.1 : 1;
    face.material.map = time < M.again ? faces[0] : faces[1];
    const changed = time >= M.again && time < M.again + 0.08;
    face.material.color.setScalar(changed ? 0.15 : on);
    const blink = Math.floor(since * 2.5) % 2 === 0 ? 1 : 0.35;
    lamp.intensity = on * blink * 0.012;
    glow.intensity = on * 0.006;
    made.frame(shot, time);
  };
}

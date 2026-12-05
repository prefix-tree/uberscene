// The film's first twelve seconds, as one move: the helmet print fills the frame; the lens pulls back and it lies
// on the desk beside a model of his capsule; the lamp dies, a red light comes up, and the model is Gemini 8 in the
// dark, tumbling faster; it tumbles into the lens, and when it clears we are over the print of its recovery.
import type { ThreeSetupFunction } from "@uberscene/kit";

import { FPS, type Shot } from "./lens";
import { LIGHT, MODEL, PRINTS, RIM_FROM, room } from "./set";

type Vec = readonly [number, number, number];

/** The moments of the move, in seconds. */
export const S = {
  open: 0,
  desk: 3.6,
  model: 4.7,
  dark: 5.9,
  space: 6.8,
  whip: 8.4,
  cover: 9.3,
  clear: 9.85,
  end: 11,
} as const;
export const SLICE = S.end;

const FOV = 40;
const AWAY: Vec = [0, 0, -1];
const UP: Vec = [0, 1, 0];

const HELMET = PRINTS.helmet;
const RECOVERY = PRINTS.recovery;
const FACE: Vec = [HELMET.x - 0.012, 0.004, HELMET.z - 0.005];
const ON_STAND: Vec = [MODEL.x, MODEL.height + 0.003, MODEL.z];
/** Where the capsule hangs once it has left the desk. */
const ALOFT: Vec = [0.16, 0.62, -0.08];

interface Key extends Shot {
  readonly at: number;
}

/** The lens's path. Between two keys it eases, and keeps a little of its speed at each, so it never stands still; the print's top is away from us while we look straight down. */
const PATH: readonly Key[] = [
  { at: S.open, from: [FACE[0] - 0.012, 0.25, FACE[2] - 0.004], focus: FACE, up: AWAY, aperture: 0.002, fov: FOV },
  {
    at: S.desk,
    from: [-0.3, 0.66, 1.02],
    focus: [HELMET.x, 0.005, HELMET.z - 0.02],
    up: UP,
    aperture: 0.009,
    fov: FOV,
  },
  { at: S.model, from: [-0.2, 0.56, 0.86], focus: ON_STAND, up: UP, aperture: 0.01, fov: FOV },
  { at: S.dark, from: [-0.08, 0.5, 0.66], focus: ON_STAND, up: UP, aperture: 0.008, fov: FOV },
  { at: S.space, from: [0.0, 0.56, 0.5], focus: ALOFT, up: UP, aperture: 0.006, fov: FOV },
  { at: S.cover, from: [0.06, 0.6, 0.42], focus: ALOFT, up: UP, aperture: 0.006, fov: FOV },
  // Behind the capsule's dark end, the lens is put over the recovery print.
  {
    at: S.cover,
    from: [RECOVERY.x, 0.24, RECOVERY.z],
    focus: [RECOVERY.x, 0.004, RECOVERY.z],
    up: AWAY,
    aperture: 0.005,
    fov: FOV,
  },
  {
    at: S.end,
    from: [RECOVERY.x + 0.01, 0.34, RECOVERY.z + 0.01],
    focus: [RECOVERY.x, 0.004, RECOVERY.z],
    up: AWAY,
    aperture: 0.005,
    fov: FOV,
  },
];

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * x * (x * (6 * x - 15) + 10);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mix3 = (a: Vec, b: Vec, k: number): Vec => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
/** 0 before `from`, 1 after `to`, eased between. */
const ramp = (time: number, from: number, to: number) => ease(clamp((time - from) / (to - from)));

/** The shot at a moment: the path, with a breath of drift so the lens is never quite still. */
export function shotAt(time: number): Shot {
  let next = PATH.findIndex((key) => key.at > time);
  if (next === -1) next = PATH.length - 1;
  const a = PATH[Math.max(0, next - 1)] as Key;
  const b = PATH[next] as Key;
  const x = b.at > a.at ? clamp((time - a.at) / (b.at - a.at)) : 1;
  const k = 0.16 * x + 0.84 * ease(x);
  const from = mix3(a.from, b.from, k);
  const up = mix3(a.up ?? UP, b.up ?? UP, k);
  const sway = 0.0035;
  return {
    from: [
      from[0] + Math.sin(time * 0.9) * sway + Math.sin(time * 2.3 + 1) * sway * 0.3,
      from[1] + Math.sin(time * 0.7 + 2) * sway * 0.6,
      from[2] + Math.cos(time * 1.1) * sway,
    ],
    // Once the lens is on the model it stays on it, wherever it goes, until it comes at the lens.
    focus:
      time < S.cover
        ? mix3(mix3(a.focus, b.focus, k), capsuleAt(time), ramp(time, S.desk, S.model))
        : mix3(a.focus, b.focus, k),
    up,
    aperture: mix(a.aperture, b.aperture, k),
    fov: mix(a.fov, b.fov, k),
  };
}

/** Where the capsule hangs before it comes at the lens: on its stand, then aloft, bobbing a little. */
export function capsuleAt(time: number): Vec {
  const lift = ramp(time, S.model + 0.5, S.space);
  const here = mix3(ON_STAND, ALOFT, lift);
  return [here[0], here[1] + Math.sin(time * 0.8) * 0.006 * lift, here[2]];
}

/** How far the capsule has turned about its tumbling axis, in radians: slow, then faster and faster. */
function tumble(time: number): number {
  const since = Math.max(0, time - S.dark);
  // The turning speeds up as the square of the time: 0 at first, about a turn and a half a second at the whip.
  const rate = 9.5 / (S.cover - S.dark) ** 2;
  return (rate * since ** 3) / 3;
}

export const slice: ThreeSetupFunction = (setup) => {
  const { scene, camera, THREE } = setup;
  const made = room(setup);
  // biome-ignore lint/suspicious/noExplicitAny: three.js objects are untyped in a film file.
  let craft: any = null;
  // biome-ignore lint/suspicious/noExplicitAny: three.js objects are untyped in a film file.
  let stand: any = null;
  let rest: { turn: unknown; size: number } | null = null;
  void made.model.then((model) => {
    stand = model.stand;
    craft = model.craft;
    scene.attach(craft);
    rest = { turn: craft.quaternion.clone(), size: craft.scale.x };
  });

  // Stars, far off and faint: what the dark behind the desk turns out to be.
  const places: number[] = [];
  let seed = 3;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 700; i++) {
    const [a, y] = [random() * Math.PI * 2, random() * 1.2 - 0.2];
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    places.push(Math.cos(a) * r * 40, y * 40, Math.sin(a) * r * 40);
  }
  const starShape = new THREE.BufferGeometry();
  starShape.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
  const starLook = new THREE.PointsMaterial({
    color: "#cfd8ff",
    size: 2.2,
    sizeAttenuation: false,
    fog: false,
    transparent: true,
    opacity: 0,
  });
  scene.add(new THREE.Points(starShape, starLook));

  // The thruster that would not shut: a jet from the capsule's side, white at the nozzle, widening and dying out.
  const flame = new THREE.PointLight("#ffb060", 0, 0.6, 2);
  const fade = document.createElement("canvas");
  fade.width = 4;
  fade.height = 128;
  const pen = fade.getContext("2d");
  if (pen) {
    // The cone's tip, at the nozzle, is the top of this picture.
    const dying = pen.createLinearGradient(0, 0, 0, 128);
    dying.addColorStop(0, "#ffffff");
    dying.addColorStop(0.25, "#9a9a9a");
    dying.addColorStop(1, "#000000");
    pen.fillStyle = dying;
    pen.fillRect(0, 0, 4, 128);
  }
  const dies = new THREE.CanvasTexture(fade);
  const jet = (radius: number, length: number, color: string, strength: number) => {
    const shape = new THREE.ConeGeometry(radius, length, 20, 1, true);
    // The tip sits at the part's own origin, so the jet grows from the nozzle when it is stretched.
    shape.translate(0, -length / 2, 0);
    const look = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(strength),
      map: dies,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    });
    return new THREE.Mesh(shape, look);
  };
  const flare = new THREE.Group();
  const plume = jet(0.011, 0.11, "#ff7a2e", 1.1);
  const core = jet(0.0042, 0.06, "#fff1d6", 2.4);
  flare.add(plume, core);

  const lensRight = new THREE.Vector3();
  const lensUp = new THREE.Vector3();
  const lensAhead = new THREE.Vector3();
  const place = new THREE.Vector3();
  const facing = new THREE.Quaternion();
  const turning = new THREE.Quaternion();
  const AXIS = new THREE.Vector3(1, 0, 0.35).normalize();
  const NOSE = new THREE.Vector3(0, 1, 0);

  return ({ time }) => {
    const shot = shotAt(time);
    const dark = ramp(time, S.model + 0.3, S.dark + 0.2);
    const home = time >= S.cover;
    // The lamp dies as the model becomes the capsule, and is back on once the capsule covers the lens.
    const back = ramp(time, S.cover, S.clear);
    made.key.intensity = LIGHT.key * (home ? back : 1 - dark);
    made.fill.intensity = LIGHT.fill * (home ? 1 : 1 + dark * 5);
    made.rim.intensity = LIGHT.rim * (home ? 1 : 1 + dark * 5);
    made.studio(home ? 1 : 1 - dark * 0.55);
    starLook.opacity = home ? 0 : dark * 0.9;
    if (!craft || !rest) {
      made.frame(shot, time);
      return;
    }
    if (!flare.parent) {
      craft.add(flare, flame);
      const reach = 1 / rest.size;
      flare.scale.setScalar(reach);
      flare.position.set(0.046 * reach, -0.04 * reach, 0);
      // The jet's far end points out from the capsule's side.
      flare.rotation.z = Math.PI / 2;
      flame.position.copy(flare.position);
    }
    stand.visible = !home || time > S.end;
    stand.traverse((part: { material?: { transparent: boolean; opacity: number } }) => {
      if (!part.material) return;
      part.material.transparent = true;
      part.material.opacity = 1 - ramp(time, S.model + 0.4, S.dark);
    });

    // Where the capsule is: on its stand, then aloft, then coming at the lens and past it.
    const lift = ramp(time, S.model + 0.5, S.space);
    place.set(...capsuleAt(time));
    made.frame({ ...shot, aperture: 0 }, time);
    camera.updateMatrixWorld();
    lensRight.setFromMatrixColumn(camera.matrixWorld, 0);
    lensUp.setFromMatrixColumn(camera.matrixWorld, 1);
    lensAhead.setFromMatrixColumn(camera.matrixWorld, 2).negate();
    const come = ramp(time, S.whip, S.cover);
    const gone = clamp((time - S.cover) / (S.clear - S.cover));
    const leave = gone ** 1.5;
    // It crosses the lens standing in the frame, nose up, its wide end before the glass, and leaves upward: its
    // hull streaks past, and what is behind its end is the print.
    const atLens = new THREE.Vector3()
      .copy(camera.position)
      .addScaledVector(lensAhead, 0.14)
      .addScaledVector(lensRight, leave * 0.05)
      .addScaledVector(lensUp, 0.06 + leave * 0.7);
    if (home) place.copy(atLens);
    else place.lerp(atLens, come * come);
    craft.position.copy(place);
    // The lens holds the capsule in focus as it comes; the first aim above gave the lens's own axes.
    const hold = home ? 0 : come;
    made.frame({ ...shot, focus: mix3(shot.focus, [place.x, place.y, place.z], hold) }, time);
    made.rim.position.set(place.x + RIM_FROM[0], place.y + RIM_FROM[1], place.z + RIM_FROM[2]);
    made.rim.target.position.copy(place);

    // How it is turned: as it sat on the stand, tumbling about its side, and at the last upright before the lens.
    turning.setFromAxisAngle(AXIS, tumble(time));
    craft.quaternion.copy(turning).multiply(rest.turn);
    facing.setFromUnitVectors(NOSE, lensUp);
    turning.setFromAxisAngle(NOSE, tumble(time) * 0.6);
    facing.multiply(turning);
    craft.quaternion.slerp(facing, home ? 1 : ramp(time, S.whip + 0.2, S.cover - 0.05));
    craft.scale.setScalar(rest.size * (1 + lift * 0.4));

    const burn = home ? 0 : ramp(time, S.dark + 0.3, S.dark + 0.5) * (0.75 + 0.25 * Math.sin(time * FPS * 2.1));
    plume.material.opacity = burn;
    core.material.opacity = burn;
    flare.scale.y = (1 / rest.size) * (0.85 + 0.3 * Math.sin(time * FPS * 1.3) * Math.sin(time * FPS * 0.37));
    flame.intensity = burn * 0.5;
  };
};

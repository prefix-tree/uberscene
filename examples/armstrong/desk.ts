// The film's second chapter, still one move: the lens glides low across the desk to the print of his lunar trainer;
// the craft lifts off its paper; the lens draws back; a calendar page falls across it, and when it has passed it is
// night at the desk, the lamp comes on, and the year glows in the dark behind.
import type { ThreeSetupFunction } from "@uberscene/kit";

import { clamp, follow, type Key, ramp, type Shot, type Vec } from "./lens";
import { S } from "./opening";
import { LIGHT, PRINTS, printPicture, type Room } from "./set";

/** The moments of the chapter, in seconds of the film. */
export const D = {
  start: S.end,
  trainer: S.end + 2.4,
  lift: S.end + 3,
  back: S.end + 4.8,
  page: S.end + 5.9,
  cover: S.end + 6.4,
  clear: S.end + 6.9,
  lamp: S.end + 7.5,
  year: S.end + 8,
  end: S.end + 11,
} as const;

const FOV = 40;
const AWAY: Vec = [0, 0, -1];
const UP: Vec = [0, 1, 0];
const RECOVERY = PRINTS.recovery;
const TRAINER = PRINTS.trainer;
/** How high the craft rises off its print. */
const RISE = 0.075;
/** Where the year hangs, behind the desk. */
const YEAR: Vec = [0.02, 0.4, -1.25];

const PATH: readonly Key[] = [
  {
    at: D.start,
    from: [RECOVERY.x + 0.01, 0.34, RECOVERY.z + 0.01],
    focus: [RECOVERY.x, 0.004, RECOVERY.z],
    up: AWAY,
    aperture: 0.005,
    fov: FOV,
  },
  {
    at: D.trainer,
    from: [TRAINER.x - 0.1, 0.3, TRAINER.z + 0.24],
    focus: [TRAINER.x, 0.01, TRAINER.z],
    up: UP,
    aperture: 0.008,
    fov: FOV,
  },
  {
    at: D.back,
    from: [TRAINER.x - 0.03, 0.21, TRAINER.z + 0.3],
    focus: [TRAINER.x, RISE, TRAINER.z],
    up: UP,
    aperture: 0.007,
    fov: FOV,
  },
  {
    at: D.cover,
    from: [TRAINER.x - 0.22, 0.36, TRAINER.z + 0.5],
    focus: [TRAINER.x - 0.05, 0.03, TRAINER.z - 0.05],
    up: UP,
    aperture: 0.008,
    fov: FOV,
  },
  // Behind the falling page, the lens is put back over the whole desk.
  { at: D.cover, from: [-0.16, 0.42, 1.0], focus: [0, 0.06, 0.05], up: UP, aperture: 0.009, fov: FOV },
  { at: D.year, from: [-0.1, 0.38, 0.92], focus: [0, 0.1, -0.1], up: UP, aperture: 0.01, fov: FOV },
  { at: D.end, from: [0.0, 0.33, 0.7], focus: YEAR, up: UP, aperture: 0.012, fov: FOV },
];

export function shotAt(time: number): Shot {
  return follow(PATH, time);
}

/** Where the craft is once it has left its print. */
export function trainerAt(time: number): Vec {
  return [TRAINER.x, 0.008 + RISE * ramp(time, D.lift, D.lift + 1.3), TRAINER.z];
}

/** A page of a wall calendar: the month, the year, and the day ringed. */
function calendar(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 1024;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("no 2d canvas");
  pen.fillStyle = "#e9e2d0";
  pen.fillRect(0, 0, 768, 1024);
  pen.fillStyle = "#a3261c";
  pen.fillRect(0, 0, 768, 210);
  pen.fillStyle = "#f3ecdb";
  pen.textAlign = "center";
  pen.font = "700 120px Georgia, serif";
  pen.fillText("JULY", 384, 128);
  pen.font = "400 44px Georgia, serif";
  pen.fillText("1 9 6 9", 384, 188);
  pen.fillStyle = "#2a2622";
  pen.font = "600 30px Georgia, serif";
  ["S", "M", "T", "W", "T", "F", "S"].forEach((day, column) => {
    pen.fillText(day, 84 + column * 100, 280);
  });
  pen.font = "400 58px Georgia, serif";
  // July 1969 began on a Tuesday.
  for (let day = 1; day <= 31; day++) {
    const cell = day + 1;
    const [x, y] = [84 + (cell % 7) * 100, 380 + Math.floor(cell / 7) * 128];
    pen.fillStyle = "#2a2622";
    pen.fillText(String(day), x, y);
    if (day !== 20) continue;
    pen.strokeStyle = "#b3241a";
    pen.lineWidth = 7;
    pen.beginPath();
    pen.ellipse(x, y - 20, 52, 46, -0.1, 0, Math.PI * 2);
    pen.stroke();
  }
  return canvas;
}

/** The year, in red light: its figures, and the glow they throw into the haze. */
function yearSign(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("no 2d canvas");
  // The glow is as wide as the sign and half as high, and is gone before the sign's edge.
  pen.save();
  pen.scale(1, 0.5);
  const glow = pen.createRadialGradient(512, 512, 20, 512, 512, 500);
  glow.addColorStop(0, "rgba(255, 40, 24, 0.5)");
  glow.addColorStop(0.5, "rgba(255, 30, 16, 0.14)");
  glow.addColorStop(1, "rgba(255, 30, 16, 0)");
  pen.fillStyle = glow;
  pen.fillRect(0, 0, 1024, 1024);
  pen.restore();
  pen.fillStyle = "#ff2a1a";
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.font = "700 300px Oswald, 'Arial Narrow', sans-serif";
  pen.fillText("1969", 512, 270);
  return canvas;
}

/** The chapter's part of the room, and what it does at each moment. */
export function desk(setup: Parameters<ThreeSetupFunction>[0], made: Room): (time: number) => void {
  const { scene, camera, THREE } = setup;

  // The trainer, cut out of its sky, lying exactly on its own print until it lifts.
  const height = TRAINER.width * TRAINER.aspect;
  const cutShape = new THREE.PlaneGeometry(TRAINER.width, height);
  cutShape.rotateX(-Math.PI / 2);
  const cut = new THREE.Mesh(
    cutShape,
    new THREE.MeshStandardMaterial({ roughness: 0.5, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }),
  );
  cut.rotation.y = TRAINER.turn;
  cut.castShadow = true;
  cut.visible = false;
  scene.add(cut);
  // biome-ignore lint/suspicious/noExplicitAny: three.js objects are untyped in a film file.
  let whole: any = null;
  // biome-ignore lint/suspicious/noExplicitAny: three.js objects are untyped in a film file.
  let emptied: any = null;
  void setup.hold(printPicture(setup, THREE, TRAINER, "cut")).then((picture) => {
    cut.material.map = picture;
    cut.material.needsUpdate = true;
  });
  void setup.hold(printPicture(setup, THREE, TRAINER, "emptied")).then((picture) => {
    emptied = picture;
  });

  const pageMap = new THREE.CanvasTexture(calendar());
  pageMap.colorSpace = THREE.SRGBColorSpace;
  const page = new THREE.Mesh(
    new THREE.PlaneGeometry(0.21, 0.28),
    new THREE.MeshStandardMaterial({ map: pageMap, roughness: 0.6, side: THREE.DoubleSide }),
  );
  page.visible = false;
  scene.add(page);

  const signMap = new THREE.CanvasTexture(yearSign());
  signMap.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.96, 0.48),
    new THREE.MeshBasicMaterial({
      map: signMap,
      color: new THREE.Color("#ffffff").multiplyScalar(1.5),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
  );
  sign.position.set(...YEAR);
  scene.add(sign);

  const lensRight = new THREE.Vector3();
  const lensUp = new THREE.Vector3();
  const lensAhead = new THREE.Vector3();

  return (time) => {
    const shot = shotAt(time);
    const paper = made.papers.trainer;
    if (!whole && paper.material.map) whole = paper.material.map;
    const lifted = time >= D.lift;
    if (whole && emptied) paper.material.map = lifted ? emptied : whole;
    cut.visible = lifted;
    const at = trainerAt(time);
    cut.position.set(at[0], at[1], at[2]);
    const up = ramp(time, D.lift, D.lift + 1.3);
    cut.scale.setScalar(1 + up * 0.12);
    // It stands up to face the lens as it rises, and rocks, as a craft that has lost its level would.
    cut.rotation.set(up * 0.95, TRAINER.turn * (1 - up), up * 0.2 * Math.sin((time - D.lift) * 2.2), "YXZ");

    // Night falls behind the page: the lamp is out when it has passed, then comes on with a flicker.
    const night = time >= D.cover;
    const on = time < D.lamp ? 0 : time < D.lamp + 0.1 ? 0.9 : time < D.lamp + 0.17 ? 0.15 : 1;
    made.key.intensity = LIGHT.key * (night ? on * 0.5 : 1);
    made.fill.intensity = LIGHT.fill * (night ? 2.4 : 1);
    made.rim.intensity = 0;
    made.studio(night ? 0.3 + on * 0.25 : 1);
    const lit = ramp(time, D.year, D.year + 0.9);
    // It goes out as the lens leaves the desk for what is behind it.
    const gone = ramp(time, D.end + 0.3, D.end + 1.5);
    sign.material.opacity = lit * (1 - gone) * (0.92 + 0.08 * Math.sin(time * 37) * Math.sin(time * 11));

    // The page crosses the lens from above, almost flat to it, turning a little as paper does.
    made.frame({ ...shot, aperture: 0 }, time);
    camera.updateMatrixWorld();
    lensRight.setFromMatrixColumn(camera.matrixWorld, 0);
    lensUp.setFromMatrixColumn(camera.matrixWorld, 1);
    lensAhead.setFromMatrixColumn(camera.matrixWorld, 2).negate();
    const fall = clamp((time - D.page) / (D.clear - D.page));
    page.visible = time > D.page && time < D.clear;
    page.position
      .copy(camera.position)
      .addScaledVector(lensAhead, 0.085)
      .addScaledVector(lensUp, 0.21 - fall * 0.42)
      .addScaledVector(lensRight, (fall - 0.5) * 0.02);
    page.quaternion.copy(camera.quaternion);
    page.rotateX(-0.35 + fall * 0.5);
    page.rotateZ(0.12 - fall * 0.3);
    made.frame(shot, time);
  };
}

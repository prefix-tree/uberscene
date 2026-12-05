// The film's last chapter. The still horizon is a picture: the lens draws back and it is a photograph of a
// television screen, lying on the desk where the capsule's model stood. Then across the desk to his face after the
// landing, and the film's name.
import type { ThreeSetupFunction } from "@uberscene/kit";

import { L, shotAt as landed } from "./descent";
import { follow, type Key, ramp, type Shot, type Vec } from "./lens";
import { LIGHT, MODEL, PRINTS, type Room } from "./set";

/** The moments of the chapter, in seconds of the film. */
export const H = {
  start: L.end,
  desk: L.end + 2.4,
  glide: L.end + 4.6,
  face: L.end + 7.2,
  end: L.end + 10,
} as const;

const FOV = 40;
const AWAY: Vec = [0, 0, -1];
const UP: Vec = [0, 1, 0];
const AFTER = PRINTS.after;
/** The television's picture on its print: where the model stood, as tall as the frame is. */
const SCREEN = { x: MODEL.x + 0.02, y: 0.006, z: MODEL.z - 0.02, width: 0.16, height: (0.16 * 16) / 9 } as const;
/** The height from which the picture exactly fills the frame. */
const FILLS = SCREEN.height / 2 / Math.tan((FOV * Math.PI) / 360);
/** The frame the picture is kept at. */
const KEPT = [720, 1280] as const;

const PATH: readonly Key[] = [
  {
    at: H.start,
    from: [SCREEN.x, SCREEN.y + FILLS, SCREEN.z],
    focus: [SCREEN.x, SCREEN.y, SCREEN.z],
    up: AWAY,
    aperture: 0,
    fov: FOV,
  },
  {
    at: H.desk,
    from: [SCREEN.x - 0.04, 0.66, SCREEN.z + 0.3],
    focus: [SCREEN.x, SCREEN.y, SCREEN.z],
    up: AWAY,
    aperture: 0.007,
    fov: FOV,
  },
  {
    at: H.glide,
    from: [SCREEN.x - 0.2, 0.42, SCREEN.z + 0.42],
    focus: [SCREEN.x - 0.05, 0, SCREEN.z],
    up: UP,
    aperture: 0.008,
    fov: FOV,
  },
  {
    at: H.face,
    from: [AFTER.x + 0.04, 0.3, AFTER.z + 0.2],
    focus: [AFTER.x, 0.004, AFTER.z],
    up: UP,
    aperture: 0.007,
    fov: FOV,
  },
  {
    at: H.end,
    from: [AFTER.x + 0.01, 0.2, AFTER.z + 0.06],
    focus: [AFTER.x, 0.004, AFTER.z - 0.01],
    up: UP,
    aperture: 0.005,
    fov: FOV,
  },
];

/** The lens holds dead still at first, so the picture sits exactly where the ground was; then it breathes again. */
export function shotAt(time: number): Shot {
  return follow(PATH, time, 0.0035 * ramp(time, H.start + 0.4, H.start + 1.8));
}

export function screenAt(): Vec {
  return [SCREEN.x, SCREEN.y, SCREEN.z];
}

/** A television's lines, to lay over its picture. */
function lines(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 1024;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("no 2d canvas");
  pen.fillStyle = "#000000";
  for (let y = 0; y < 1024; y += 4) pen.fillRect(0, y, 8, 2);
  return canvas;
}

/** The chapter's part of the room. `leave` puts the ground away once its picture has been taken. */
export function home(setup: Parameters<ThreeSetupFunction>[0], made: Room, leave: () => void): (time: number) => void {
  const { scene, camera, renderer, THREE } = setup;
  // The ground as the lens last saw it, kept as a picture.
  const kept = new THREE.WebGLRenderTarget(KEPT[0], KEPT[1], { type: THREE.HalfFloatType });
  const last = { ...landed(L.end), aperture: 0 };

  const print = new THREE.Group();
  const paper = new THREE.Mesh(
    new THREE.PlaneGeometry(SCREEN.width + 0.022, SCREEN.height + 0.022),
    new THREE.MeshStandardMaterial({ color: "#ebe5d6", roughness: 0.45 }),
  );
  paper.receiveShadow = true;
  paper.castShadow = true;
  const picture = new THREE.Mesh(
    new THREE.PlaneGeometry(SCREEN.width, SCREEN.height),
    new THREE.MeshBasicMaterial({ map: kept.texture, fog: false }),
  );
  picture.position.z = 0.0006;
  const lineMap = new THREE.CanvasTexture(lines());
  lineMap.wrapS = THREE.RepeatWrapping;
  lineMap.wrapT = THREE.RepeatWrapping;
  lineMap.repeat.set(1, 0.6);
  const scan = new THREE.Mesh(
    new THREE.PlaneGeometry(SCREEN.width, SCREEN.height),
    new THREE.MeshBasicMaterial({ map: lineMap, transparent: true, opacity: 0, depthWrite: false, fog: false }),
  );
  scan.position.z = 0.0009;
  print.add(paper, picture, scan);
  // It lies on the desk with its top away from us, as the lens looks down on it.
  print.rotation.x = -Math.PI / 2;
  print.position.set(SCREEN.x, SCREEN.y - 0.0006, SCREEN.z);
  print.visible = false;
  scene.add(print);

  return (time) => {
    // Take the picture: the ground exactly as the last chapter left it, with nothing of this one in it.
    print.visible = false;
    made.frame(last, time);
    renderer.setRenderTarget(kept);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    leave();

    print.visible = true;
    // A television's lines come up over it as the lens draws back, and it dims to a screen's glow.
    const back = ramp(time, H.start + 0.2, H.start + 1.6);
    scan.material.opacity = back * 0.4;
    picture.material.color.setScalar(1 + back * 0.25);
    made.key.intensity = LIGHT.key;
    made.fill.intensity = LIGHT.fill;
    made.rim.intensity = 0;
    made.studio(1);
    made.frame(shotAt(time), time);
  };
}

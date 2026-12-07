// The film's fourth chapter: the lens goes through the hole of the alarm's first figure, and what was behind the
// display is the ground coming up. A red ring hangs over the place he will land, counting his fuel; the lens comes
// down to the ring's own height, where a ring is a line; the line beats with his pulse, then lies still: the horizon.
import type { ThreeSetupFunction } from "@uberscene/kit";

import { clamp, follow, type Key, ramp, type Shot, type Vec } from "./lens";
import { HOLE, LAST, M } from "./moon";
import { type Room, stars } from "./set";

/** The moments of the chapter, in seconds of the film. */
export const L = {
  start: M.end,
  through: M.end + 1.5,
  over: M.end + 2.6,
  stick: M.end + 4.4,
  ring: M.end + 5.8,
  thirty: M.end + 7.6,
  tip: M.end + 8.6,
  line: M.end + 9.8,
  flat: M.end + 12.2,
  end: M.end + 14,
} as const;

const FOV = 40;
const UP: Vec = [0, 1, 0];
/** The ground's height, and the place he lands: the ring hangs over it. */
const GROUND = -30;
const SITE: Vec = [HOLE[0], GROUND, -125];
const RING: Vec = [SITE[0], GROUND + 3, SITE[2]];
const RADIUS = 4;

const PATH: readonly Key[] = [
  { at: L.start, from: LAST.from, focus: LAST.focus, up: UP, aperture: 0.004, fov: FOV },
  { at: L.start + 0.9, from: [HOLE[0], HOLE[1], HOLE[2] + 0.07], focus: HOLE, up: UP, aperture: 0.001, fov: FOV },
  {
    at: L.through,
    from: [HOLE[0], HOLE[1], HOLE[2] - 0.2],
    focus: [HOLE[0], HOLE[1] - 4, HOLE[2] - 40],
    up: UP,
    aperture: 0.001,
    fov: FOV,
  },
  { at: L.over, from: [HOLE[0], -9, -42], focus: [HOLE[0], GROUND, -84], up: UP, aperture: 0.02, fov: FOV },
  { at: L.stick, from: [HOLE[0] + 4, -21, -84], focus: [SITE[0], GROUND, -112], up: UP, aperture: 0.03, fov: FOV },
  { at: L.ring, from: [HOLE[0] + 2.5, -24, -105], focus: RING, up: UP, aperture: 0.04, fov: FOV },
  { at: L.tip, from: [RING[0], RING[1] + 1.4, RING[2] + 12.5], focus: RING, up: UP, aperture: 0.04, fov: FOV },
  // At the ring's own height it is a line, and the line is where the ground meets the sky.
  { at: L.line, from: [RING[0], RING[1], RING[2] + 12], focus: RING, up: UP, aperture: 0.03, fov: FOV },
  { at: L.flat, from: [RING[0] + 0.3, RING[1], RING[2] + 11.4], focus: RING, up: UP, aperture: 0.03, fov: FOV },
  {
    at: L.end,
    from: [RING[0] + 0.4, GROUND + 1.5, RING[2] + 11],
    focus: [RING[0], GROUND + 1.5, RING[2] - 200],
    up: UP,
    aperture: 0.03,
    fov: FOV,
  },
];

export function shotAt(time: number): Shot {
  return follow(PATH, time);
}

/** The ground as a picture of heights: craters of every size, light is high. One tile, repeated. */
function heights(): HTMLCanvasElement {
  const size = 2048;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("no 2d canvas");
  pen.fillStyle = "#808080";
  pen.fillRect(0, 0, size, size);
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // A crater: a bowl with a raised rim. Drawn at the tile's edges too, so the tile repeats without a seam.
  const crater = (x: number, y: number, r: number) => {
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const bowl = pen.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r * 1.35);
        bowl.addColorStop(0, "rgba(40, 40, 40, 0.9)");
        bowl.addColorStop(0.62, "rgba(60, 60, 60, 0.75)");
        bowl.addColorStop(0.78, "rgba(215, 215, 215, 0.7)");
        bowl.addColorStop(1, "rgba(128, 128, 128, 0)");
        pen.fillStyle = bowl;
        pen.beginPath();
        pen.arc(x + dx, y + dy, r * 1.35, 0, Math.PI * 2);
        pen.fill();
      }
    }
  };
  for (let i = 0; i < 520; i++) {
    // Many small, few large.
    const r = 5 + 150 * random() ** 5;
    crater(random() * size, random() * size, r);
  }
  // Fine roughness over everything.
  const dots = pen.getImageData(0, 0, size, size);
  for (let i = 0; i < dots.data.length; i += 4) {
    const speck = (random() * 2 - 1) * 16;
    dots.data[i] = (dots.data[i] ?? 0) + speck;
    dots.data[i + 1] = (dots.data[i + 1] ?? 0) + speck;
    dots.data[i + 2] = (dots.data[i + 2] ?? 0) + speck;
  }
  pen.putImageData(dots, 0, 0);
  return canvas;
}

/** A number in red light, to hang in the dark beside the ring. */
function figure(text: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 512;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("no 2d canvas");
  pen.fillStyle = "#ff2a1a";
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.font = "700 400px Oswald, 'Arial Narrow', sans-serif";
  pen.fillText(text, 384, 270);
  return canvas;
}

/** The chapter's part of the room: what it does at each moment, and how it is put away when the film leaves it. */
export function descent(
  setup: Parameters<ThreeSetupFunction>[0],
  made: Room,
): { at: (time: number) => void; away: () => void } {
  const { scene, camera, THREE } = setup;
  const world = new THREE.Group();
  world.visible = false;
  scene.add(world);

  const relief = new THREE.CanvasTexture(heights());
  relief.wrapS = THREE.RepeatWrapping;
  relief.wrapT = THREE.RepeatWrapping;
  relief.repeat.set(7, 7);
  relief.anisotropy = 8;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900),
    new THREE.MeshStandardMaterial({
      color: "#8d8a86",
      bumpMap: relief,
      bumpScale: 9,
      roughness: 1,
      metalness: 0,
      fog: false,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(SITE[0], GROUND, SITE[2] - 150);
  world.add(ground);

  // Boulders round the place the computer was taking them to.
  const stone = new THREE.MeshStandardMaterial({ color: "#77736e", roughness: 1, flatShading: true, fog: false });
  let seed = 23;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 90; i++) {
    const [angle, far] = [random() * Math.PI * 2, 6 + random() * 34];
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.25 + random() ** 3 * 1.6, 1), stone);
    rock.position.set(SITE[0] + Math.cos(angle) * far, GROUND + 0.1, SITE[2] + Math.sin(angle) * far);
    rock.scale.set(1, 0.55 + random() * 0.4, 0.8 + random() * 0.5);
    rock.rotation.set(random() * 3, random() * 3, random() * 3);
    world.add(rock);
  }
  // A low sun from the left, as it was that morning on the Moon.
  const sun = new THREE.DirectionalLight("#fff6ea", 0);
  sun.position.set(-8, 1.6, 2);
  scene.add(sun);
  const sky = stars(THREE, 29);
  scene.add(sky);

  const glowing = (color: string, strength: number) =>
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(strength),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(RADIUS, 0.035, 12, 240), glowing("#ff2a1a", 2.2));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(...RING);
  world.add(ring);

  const numbers = ["60", "30", "150"].map((text) => {
    const map = new THREE.CanvasTexture(figure(text));
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  });
  const count = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 2.2), glowing("#ffffff", 1.6));
  count.material.map = numbers[0];
  count.material.blending = THREE.AdditiveBlending;
  world.add(count);

  // His pulse: a ribbon along the line the ring has become, its height set at each moment.
  const STEPS = 480;
  const SPAN = 9;
  const ribbon = new THREE.PlaneGeometry(SPAN, 1, STEPS, 1);
  const trace = new THREE.Mesh(ribbon, glowing("#ff2a1a", 2.4));
  trace.position.set(RING[0], RING[1], RING[2] + RADIUS + 0.02);
  world.add(trace);
  /** One beat's shape, for `x` from 0 to 1: flat, a small rise, a sharp spike up and down, a slow bump. */
  const beat = (x: number) => {
    const bump = (at: number, wide: number, high: number) => high * Math.exp(-(((x - at) / wide) ** 2));
    return (
      bump(0.2, 0.035, 0.12) -
      bump(0.31, 0.012, 0.18) +
      bump(0.345, 0.014, 1) -
      bump(0.385, 0.014, 0.3) +
      bump(0.6, 0.06, 0.22)
    );
  };

  const away = () => {
    world.visible = false;
    sun.intensity = 0;
    sky.material.opacity = 0;
    camera.far = 60;
    camera.near = 0.02;
    camera.updateProjectionMatrix();
  };
  const at = (time: number) => {
    const shot = shotAt(time);
    world.visible = true;
    sky.material.opacity = 0.85;
    sun.intensity = 3.4;
    made.studio(0.2);

    const drawn = ramp(time, L.ring, L.ring + 0.7);
    const still = ramp(time, L.flat, L.flat + 1.1);
    ring.material.opacity = drawn * (1 - still);
    ring.scale.setScalar(0.6 + 0.4 * drawn);

    // The count hangs to the right of the ring, facing the lens; at the line it is his pulse instead.
    const pulsing = time >= L.line;
    count.material.map = pulsing ? numbers[2] : time >= L.thirty ? numbers[1] : numbers[0];
    const changed = Math.min(Math.abs(time - L.thirty), Math.abs(time - L.line)) < 0.07;
    const said = pulsing
      ? ramp(time, L.line + 0.3, L.line + 0.7) * (1 - ramp(time, L.flat - 0.4, L.flat))
      : ramp(time, L.ring + 0.5, L.ring + 0.9) * (1 - ramp(time, L.tip + 0.5, L.line - 0.2));
    count.material.opacity = changed ? 0.2 : said;
    count.position.set(
      RING[0] + (pulsing ? 0 : 0.4),
      RING[1] + (pulsing ? 1.45 : 2.3),
      RING[2] + (pulsing ? RADIUS : 0),
    );
    count.quaternion.copy(camera.quaternion);
    count.scale.setScalar(pulsing ? 0.42 : 1);

    // The pulse: beats run along the line, two and a half a second, then die away.
    const alive = ramp(time, L.line, L.line + 0.5) * (1 - still);
    trace.material.opacity = alive;
    const places = ribbon.attributes.position;
    const thick = 0.03;
    for (let i = 0; i <= STEPS; i++) {
      const x = i / STEPS;
      const phase = (x * 5 - (time - L.line) * 2.5) % 1;
      const high = beat(phase < 0 ? phase + 1 : phase) * 1.5 * alive * clamp(1 - Math.abs(x - 0.5) * 1.2);
      places.setY(i, high + thick);
      places.setY(i + STEPS + 1, high - thick);
    }
    places.needsUpdate = true;
    // The ground is far wider than the room: the lens must see that far, and once through the hole need not see near.
    const near = time > L.through + 0.3 ? 0.4 : 0.02;
    if (camera.far !== 1500 || camera.near !== near) {
      camera.far = 1500;
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    made.frame(shot, time);
    sky.position.copy(camera.position);
  };
  return { at, away };
}

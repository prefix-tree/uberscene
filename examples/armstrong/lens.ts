// A lens with an aperture. The composition's motion blur draws each frame several times across the shutter's open
// time; `aim` puts the camera at a different point of the aperture's disc on each of those draws and turns it back
// to the point in focus. Averaged, what sits at the focus distance stays sharp and the rest spreads into a disc the
// size the aperture gives it, on top of the blur of whatever moved. One pass: focus, motion blur, smooth edges.

/** The film's frame rate and shutter; `film.tsx` gives the same numbers to the composition. */
export const FPS = 30;
const SHUTTER = { shutterAngle: 180, samples: 24 } as const;

let samples: number = SHUTTER.samples;

/** The shutter with fewer draws a frame, for a render made to be watched once. `aim` spreads over the same count. */
export function shutter(draws: number = SHUTTER.samples) {
  samples = draws;
  return { shutterAngle: SHUTTER.shutterAngle, samples: draws };
}

export type Vec = readonly [number, number, number];

export interface Shot {
  readonly from: Vec;
  /** The point in focus; the lens looks at it. */
  readonly focus: Vec;
  readonly up?: Vec;
  /** The aperture's radius, in the world's units. 0 is a pinhole: everything sharp. */
  readonly aperture: number;
  readonly fov: number;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** Which of the shutter's draws this time is: 0 for the frame's own moment, up to `samples - 1`. */
function drawOf(time: number): number {
  const frames = time * FPS;
  const into = Math.max(0, frames - Math.floor(frames + 1e-6));
  return Math.round((into / (SHUTTER.shutterAngle / 360)) * samples) % samples;
}

// biome-ignore lint/suspicious/noExplicitAny: three.js objects are untyped in a film file.
export function aim(camera: any, THREE: any, shot: Shot, time: number): void {
  const up = shot.up ?? [0, 1, 0];
  camera.up.set(...up);
  camera.position.set(...shot.from);
  camera.lookAt(...shot.focus);
  if (camera.fov !== shot.fov) {
    camera.fov = shot.fov;
    camera.updateProjectionMatrix();
  }
  if (shot.aperture <= 0) return;
  camera.updateMatrixWorld();
  const draw = drawOf(time);
  // A sunflower of points over the disc, turned a little each frame so the pattern never stands still.
  const radius = shot.aperture * Math.sqrt((draw + 0.5) / samples);
  const angle = draw * GOLDEN + Math.floor(time * FPS + 1e-6) * 1.7;
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const above = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  camera.position.addScaledVector(right, Math.cos(angle) * radius).addScaledVector(above, Math.sin(angle) * radius);
  camera.up.copy(above);
  camera.lookAt(...shot.focus);
}

/**
 * Where a point of the world falls in the frame for a shot, as fractions of the frame from its top left corner, and
 * whether it is ahead of the lens. `shape` is the frame's width over its height.
 */
export function project(shot: Shot, point: Vec, shape: number): { x: number; y: number; ahead: boolean } {
  const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a: Vec, b: Vec): Vec => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const unit = (a: Vec): Vec => {
    const length = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / length, a[1] / length, a[2] / length];
  };
  const ahead = unit(sub(shot.focus, shot.from));
  const right = unit(cross(ahead, shot.up ?? [0, 1, 0]));
  const above = cross(right, ahead);
  const to = sub(point, shot.from);
  const depth = dot(to, ahead);
  const half = Math.tan((shot.fov * Math.PI) / 360);
  return {
    x: 0.5 + dot(to, right) / (depth * half * shape) / 2,
    y: 0.5 - dot(to, above) / (depth * half) / 2,
    ahead: depth > 0,
  };
}

export const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * x * (x * (6 * x - 15) + 10);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const mix3 = (a: Vec, b: Vec, k: number): Vec => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
/** 0 before `from`, 1 after `to`, eased between. */
export const ramp = (time: number, from: number, to: number) => ease(clamp((time - from) / (to - from)));

/** A shot the lens is at, at a moment. Two keys at one moment are a step: the lens is put elsewhere. */
export interface Key extends Shot {
  readonly at: number;
}

/**
 * The shot at a moment along a path of keys. Between two keys the lens eases, and keeps a little of its speed at
 * each, so it never stands still; a breath of drift (`sway`, in the world's units) is added on top.
 */
export function follow(path: readonly Key[], time: number, sway = 0.0035): Shot {
  let next = path.findIndex((key) => key.at > time);
  if (next === -1) next = path.length - 1;
  const a = path[Math.max(0, next - 1)] as Key;
  const b = path[next] as Key;
  const x = b.at > a.at ? clamp((time - a.at) / (b.at - a.at)) : 1;
  const k = 0.16 * x + 0.84 * ease(x);
  const from = mix3(a.from, b.from, k);
  return {
    from: [
      from[0] + Math.sin(time * 0.9) * sway + Math.sin(time * 2.3 + 1) * sway * 0.3,
      from[1] + Math.sin(time * 0.7 + 2) * sway * 0.6,
      from[2] + Math.cos(time * 1.1) * sway,
    ],
    focus: mix3(a.focus, b.focus, k),
    up: mix3(a.up ?? [0, 1, 0], b.up ?? [0, 1, 0], k),
    aperture: mix(a.aperture, b.aperture, k),
    fov: mix(a.fov, b.fov, k),
  };
}

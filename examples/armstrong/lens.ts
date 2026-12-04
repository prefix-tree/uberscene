// A lens with an aperture. The composition's motion blur draws each frame several times across the shutter's open
// time; `aim` puts the camera at a different point of the aperture's disc on each of those draws and turns it back
// to the point in focus. Averaged, what sits at the focus distance stays sharp and the rest spreads into a disc the
// size the aperture gives it, on top of the blur of whatever moved. One pass: focus, motion blur, smooth edges.

/** The film's frame rate and shutter; `video.tsx` gives the same numbers to the composition. */
export const FPS = 30;
export const SHUTTER = { shutterAngle: 180, samples: 24 } as const;

let samples: number = SHUTTER.samples;

/** The shutter with fewer draws a frame, for a render made to be watched once. `aim` spreads over the same count. */
export function shutter(draws: number = SHUTTER.samples) {
  samples = draws;
  return { shutterAngle: SHUTTER.shutterAngle, samples: draws };
}

type Vec = readonly [number, number, number];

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

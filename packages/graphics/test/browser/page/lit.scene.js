// A sphere lit by a sun whose intensity and colour are keyed in the stage: dim and cool at the start, bright and warm
// four seconds in. The browser test reads that the later frame is brighter, in the preview and the export alike.

export const length = 4;

export const stage = {
  camera: { position: [0, 0, 6], lookAt: [0, 0, 0], fov: 35 },
  fill: { type: "ambient", intensity: 0.15 },
  sun: {
    type: "directional",
    position: [3, 4, 5],
    intensity: [
      { at: 0.5, value: 0.3 },
      { at: 3.5, value: 3 },
    ],
    color: [
      { at: 0.5, value: "#8fb4ff" },
      { at: 3.5, value: "#ffd2a0" },
    ],
  },
};

export function build({ THREE, scene }) {
  scene.background = new THREE.Color(0x101010);
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(1.4, 64, 32),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
  );
  scene.add(ball);
  return { ball };
}

// The crossing scene (examples/3d) posed in Node: three.js computes transforms without a renderer, so this checks the
// contract itself. A frame is a function of scene time, and scene time comes from the clip like a file's source time.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import * as THREE from "three";
import { describe, expect, it } from "vitest";

import type { Scene, Stage } from "@uberscene/kit";
import { collectModule, editStage, gatherLocalFiles, loadModule, resolve, type SceneUse } from "@uberscene/sdk";

import { buildScene, poseScene } from "../src/libraries/scene3d";

const dir = join(import.meta.dirname, "..", "..", "..", "examples", "3d");
const edit = readFileSync(join(dir, "crossing.tsx"), "utf8");
const sceneText = readFileSync(join(dir, "crossing.scene.js"), "utf8");

function use(text = edit, scene = sceneText): { use: SceneUse; start: number; in: number; speed: number } {
  const files = gatherLocalFiles(text, (p) => (p === "crossing.scene.js" ? scene : undefined));
  const state = resolve(collectModule(loadModule(text, { files }) as never, {}), { assets: {} } as never);
  expect(state.errors).toEqual([]);
  const clip = state.items.get("crossing-shot")!;
  return {
    use: state.scenes!.get(clip.source!.asset)!,
    start: clip.range.start.toSeconds(),
    in: clip.source!.in,
    speed: clip.source!.speed,
  };
}

/** A fresh build of the scene, and a way to show a moment of the edit as the player does (`in + elapsed × speed`). */
function stage(text = edit, scene = sceneText) {
  const u = use(text, scene);
  const built = buildScene(u.use);
  const showScene = (t: number) => poseScene(u.use, built, t);
  const showEdit = (t: number) => showScene(Math.round((u.in + (t - u.start) * u.speed) * 1e6) / 1e6);
  const pose = () => {
    const out: Record<string, number[]> = { camera: built.camera.matrixWorld.toArray(), fov: [built.camera.fov] };
    built.root.traverse((o) => {
      if (o.name) out[o.name] = o.matrixWorld.toArray();
    });
    for (const [name, o] of Object.entries(built.objects)) out[name] = o.matrixWorld.toArray();
    return out;
  };
  return { built, showScene, showEdit, pose };
}

describe("posing a scene", () => {
  it("sets the same transforms at 3.2 s by playing forward, scrubbing back and jumping there", () => {
    const forward = stage();
    for (let f = 0; f <= 96; f++) forward.showScene(f / 30);
    forward.showScene(3.2);
    const back = stage();
    for (let f = 150; f >= 96; f--) back.showScene(f / 30);
    back.showScene(3.2);
    const jump = stage();
    jump.showScene(3.2);
    expect(forward.pose()).toEqual(jump.pose());
    expect(back.pose()).toEqual(jump.pose());
    expect(jump.built.objects.walker!.position.toArray()).toEqual([1.5, 0, -0.8]);
  });

  it("walks while the walker crosses, and stands still once the path holds", () => {
    const s = stage();
    const leg = () => s.built.objects.walker!.getObjectByName("legL")!.quaternion.toArray();
    s.showScene(1);
    const a = leg();
    s.showScene(1.25);
    expect(leg()).not.toEqual(a);
    s.showScene(4);
    const still = leg();
    s.showScene(4.8);
    expect(leg()).toEqual(still);
  });

  it("moves with its clip: the pose 3.2 s into the scene is at 15.2 s or 23.2 s of the edit", () => {
    const moved = (start: number) =>
      edit.replace("start={2}", `start={${start}}`).replace("start={4}", `start={${start + 2}}`);
    const at12 = stage(moved(12));
    const at20 = stage(moved(20));
    at12.showEdit(15.2);
    at20.showEdit(23.2);
    const ref = stage();
    ref.showScene(3.2);
    expect(at12.pose()).toEqual(ref.pose());
    expect(at20.pose()).toEqual(ref.pose());
  });

  it("is trimmed like footage: a head trim of 0.4 s shows the same scene time at the same moment", () => {
    const trimmed = stage(edit.replace("start={2}", "start={2.4} in={0.4}"));
    trimmed.showEdit(5.2);
    const ref = stage();
    ref.showEdit(5.2);
    expect(trimmed.pose()).toEqual(ref.pose());
  });

  it("comes out from behind the flat on the beat, wherever the beat is", () => {
    const later = stage(edit.replace("start={4}", "start={4.5}"));
    later.showEdit(4.5);
    expect(later.built.objects.walker!.position.toArray()).toEqual([-1, 0, -0.8]);
  });

  it("uses the lens as a full-frame focal length", () => {
    const s = stage();
    s.showScene(0);
    expect(s.built.camera.fov).toBeCloseTo((2 * Math.atan(24 / (2 * 38)) * 180) / Math.PI, 6);
  });

  it("shows a drag saved to the scene file once it is loaded again", () => {
    const dragged = editStage(sceneText, { kind: "set", path: "table.position", value: [0.4, 0, 0.6] });
    const keyed = editStage(dragged, { kind: "key", path: "walker.position", at: 3.2, value: [1.2, 0, -0.6] });
    const s = stage(edit, keyed);
    s.showScene(3.2);
    expect(s.built.objects.table!.position.toArray()).toEqual([0.4, 0, 0.6]);
    expect(s.built.objects.walker!.position.toArray()).toEqual([1.2, 0, -0.6]);
  });

  it("refuses a build that returns something that is not a three.js object", () => {
    const bad = sceneText.replace("return { table, flat, walker };", "return { table, flat, walker, note: 42 };");
    expect(() => buildScene(use(edit, bad).use)).toThrow(/"note", which is not an Object3D/);
  });
});

describe("lights in the stage", () => {
  const lit = (stage: Stage, build: Scene["build"] = () => ({})): SceneUse => ({
    scene: { length: 4, stage, build },
    times: { dawn: 3 },
    width: 320,
    height: 180,
    fps: 30,
  });
  const stageOfLights: Stage = {
    camera: { position: [0, 2, 8], lookAt: [0, 0, 0], fov: 40 },
    fill: { type: "ambient", color: "#406080", intensity: 0.4 },
    sun: {
      type: "directional",
      position: [5, 10, 3],
      intensity: [
        { at: 0, value: 0.2 },
        { at: "dawn", value: 2.5 },
      ],
      color: [
        { at: 0, value: "#ff0000" },
        { at: "dawn", value: "#0000ff" },
      ],
    },
    lamp: { type: "point", position: [0, 1, 0], color: "#ffcc88", intensity: 3, distance: 6, decay: 1 },
    spot: {
      type: "spot",
      position: [2, 4, 2],
      lookAt: [
        { at: 0, value: [0, 0, 0] },
        { at: 2, value: [1, 0, -1] },
      ],
      angle: [
        { at: 0, value: 20 },
        { at: 2, value: 40 },
      ],
      penumbra: 0.3,
      intensity: 4,
    },
  };

  it("makes a three.js light of the right kind for each, named by its entry, after build", () => {
    const built = buildScene(lit(stageOfLights));
    expect(built.lights.fill).toBeInstanceOf(THREE.AmbientLight);
    expect(built.lights.sun).toBeInstanceOf(THREE.DirectionalLight);
    expect(built.lights.lamp).toBeInstanceOf(THREE.PointLight);
    expect(built.lights.spot).toBeInstanceOf(THREE.SpotLight);
    for (const name of ["fill", "sun", "lamp", "spot"])
      expect(built.root.getObjectByName(name)).toBe(built.lights[name]);
    // A directional or spot light's target is in the scene, so its lookAt moves it.
    expect((built.lights.spot as THREE.SpotLight).target.parent).toBe(built.root);
    expect(Object.keys(built.objects)).toEqual([]);
  });

  it("sets each light's channels at the frame's time: keyed intensity and colour, the spot's target and angle", () => {
    const u = lit(stageOfLights);
    const built = buildScene(u);
    const sun = built.lights.sun as THREE.DirectionalLight;
    const spot = built.lights.spot as THREE.SpotLight;
    poseScene(u, built, 0);
    expect(sun.intensity).toBe(0.2);
    expect(sun.color.getHexString(THREE.SRGBColorSpace)).toBe("ff0000");
    expect(spot.target.position.toArray()).toEqual([0, 0, 0]);
    expect(spot.angle).toBeCloseTo((20 * Math.PI) / 180, 9);
    poseScene(u, built, 3);
    expect(sun.intensity).toBe(2.5);
    expect(sun.color.getHexString(THREE.SRGBColorSpace)).toBe("0000ff");
    expect(spot.target.position.toArray()).toEqual([1, 0, -1]);
    expect(spot.angle).toBeCloseTo((40 * Math.PI) / 180, 9);
    expect(spot.penumbra).toBe(0.3);
    expect(sun.position.toArray()).toEqual([5, 10, 3]);
    // Unwritten channels keep their defaults: the sun aims at the origin.
    expect(sun.target.position.toArray()).toEqual([0, 0, 0]);
    const lamp = built.lights.lamp as THREE.PointLight;
    expect([lamp.intensity, lamp.distance, lamp.decay]).toEqual([3, 6, 1]);
    expect(lamp.color.getHexString(THREE.SRGBColorSpace)).toBe("ffcc88");
    const fill = built.lights.fill as THREE.AmbientLight;
    expect([fill.intensity, fill.color.getHexString(THREE.SRGBColorSpace)]).toEqual([0.4, "406080"]);
  });

  it("is the same light at a time however it was reached", () => {
    const u = lit(stageOfLights);
    const jump = buildScene(u);
    poseScene(u, jump, 1.5);
    const played = buildScene(u);
    for (let f = 0; f <= 90; f++) poseScene(u, played, f / 30);
    poseScene(u, played, 1.5);
    const read = (b: ReturnType<typeof buildScene>) =>
      Object.values(b.lights).map((l) => [l.intensity, l.color.getHex(), ...l.position.toArray()]);
    expect(read(played)).toEqual(read(jump));
  });

  it("refuses a light named like an object build returned", () => {
    const u = lit(stageOfLights, ({ THREE: T }) => ({ lamp: new T.Mesh() }));
    expect(() => buildScene(u)).toThrow(/a light "lamp", and its build returned an object of that name/);
  });

  it("moves the crossing's sun: warmer and dimmer at the end of the shot", () => {
    const s = stage();
    const sun = s.built.lights.sun as THREE.DirectionalLight;
    s.showScene(0);
    const early = { i: sun.intensity, c: sun.color.clone() };
    s.showScene(5);
    expect(sun.intensity).toBeLessThan(early.i);
    expect(sun.color.b).toBeLessThan(early.c.b);
    expect(s.built.lights.fill).toBeInstanceOf(THREE.AmbientLight);
  });
});

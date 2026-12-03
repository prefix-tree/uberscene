import { collectModule, Executor, loadModule } from "@uberscene/sdk";

import {
  keyedChildrenOf,
  keyTime,
  lanesOf,
  newLanes,
  picks,
  readPath,
  timelineLanesOf,
  valueAt,
} from "../registry/editor/keys";

const file = (fps: number) => `import { Composition, Shape, Title, Track } from "@uberscene/kit";
export default function Video() {
  return (
    <Composition fps={${fps}} width={640} height={360}>
      <Track id="t" layout="free">
        <Title id="a" start={1} duration={3} transform={{ opacity: [{ at: 0, value: 0 }, { at: 1, value: 1, easing: "easeOut" }] }}>A</Title>
        <Shape id="s" type="rect" start={0} duration={4} width={100} height={100} fill="#fff"
          transform={{ rotation: { type: "wiggle", amount: 2, frequency: 1 } }} />
      </Track>
    </Composition>
  );
}
`;

const executor = (fps = 30) =>
  new Executor({ tree: collectModule(loadModule(file(fps)) as never), manifest: { assets: {} } });

describe("key lanes", () => {
  it("has a lane per keyed value with each key's written time and its time in the video", () => {
    const state = executor().state();
    const lanes = lanesOf(state, "a");
    expect(lanes.map((l) => l.path)).toEqual(["transform.opacity"]);
    expect(lanes[0]!.keys).toEqual([
      { at: 0, time: 1, value: 0, easing: "linear" },
      { at: 1, time: 2, value: 1, easing: "easeOut" },
    ]);
  });

  it("shows a generator as the file writes it, with its seed left out", () => {
    const state = executor().state();
    const lane = lanesOf(state, "s").find((l) => l.path === "transform.rotation");
    expect(lane?.generator).toEqual({ type: "wiggle", amount: 2, frequency: 1 });
    expect(lane?.keys).toEqual([]);
  });

  it("writes a key on the frame nearest the playhead, as seconds into the element", () => {
    for (const fps of [24, 29.97, 30]) {
      const state = executor(fps).state();
      const at = keyTime(state, "a", "transform.opacity", 1.51);
      // The element starts at 1 s; the key sits on a frame of the video, so its time is that frame's start less 1.
      const { rate } = state.composition;
      const frameStart = Math.round(1.51 * (rate.num / rate.den)) / (rate.num / rate.den);
      expect(Math.abs(at - (frameStart - 1))).toBeLessThan(1e-9);
      expect(keyTime(state, "a", "transform.opacity", 0)).toBe(0);
    }
  });

  it("adds a key holding the value between the keys, so nothing moves", () => {
    const ex = executor();
    const lane = lanesOf(ex.state(), "a")[0]!;
    const value = valueAt(ex.state(), "a", lane.path, 0.5, lane) as number;
    expect(value).toBeGreaterThan(0);
    expect(value).toBeLessThan(1);
    const result = ex.execute({ type: "key/add", params: { id: "a", path: lane.path, at: 0.5, value } });
    expect(result.ok).toBe(true);
    expect(lanesOf(ex.state(), "a")[0]!.keys.map((k) => k.at)).toEqual([0, 0.5, 1]);
  });

  it("offers the element's other values that take keys, starting from what is written", () => {
    const state = executor().state();
    const fresh = newLanes(state, "s", lanesOf(state, "s"));
    expect(fresh).toContain("width");
    expect(fresh).not.toContain("transform.rotation");
    expect(valueAt(state, "s", "width", 0)).toBe(100);
    // Unwritten, a rotation is 0 and an opacity 1, as drawn; a box's place is left out, since the layout decides it.
    expect(valueAt(state, "s", "transform.opacity", 0)).toBe(1);
    expect(newLanes(state, "a", lanesOf(state, "a"))).toContain("transform.rotation");
    expect(newLanes(state, "a", lanesOf(state, "a"))).not.toContain("box.x");
  });

  it("moves and removes a key through the sdk", () => {
    const ex = executor();
    const path = "transform.opacity";
    const to = keyTime(ex.state(), "a", path, 2.5);
    expect(ex.execute({ type: "key/move", params: { id: "a", path, at: 1, to } }).ok).toBe(true);
    expect(lanesOf(ex.state(), "a")[0]!.keys.map((k) => k.at)).toEqual([0, 1.5]);
    expect(ex.execute({ type: "key/remove", params: { id: "a", path, at: 0 } }).ok).toBe(true);
    expect(lanesOf(ex.state(), "a")[0]!.keys.map((k) => k.at)).toEqual([1.5]);
  });

  it("reads a nested path and names a pick", () => {
    expect(readPath({ transform: { opacity: 0.5 } }, "transform.opacity")).toBe(0.5);
    expect(readPath({ effects: [{ radius: 3 }] }, "effects.0.radius")).toBe(3);
    const pick = { element: "a", path: "p", at: 1 };
    expect(picks(pick, "a", "p", 1)).toBe(true);
    expect(picks(pick, "a", "p", 2)).toBe(false);
    expect(picks(pick, "a", "p")).toBe(false);
    expect(picks({ element: "a", path: "p", generator: true }, "a", "p")).toBe(true);
  });
});

// A title's masks take keys on their own values (#235): the timeline shows them under the title, on its clock.
const square = (x: number) =>
  `[{ x: ${x}, y: 0 }, { x: ${x + 100}, y: 0 }, { x: ${x + 100}, y: 100 }, { x: ${x}, y: 100 }]`;
const masked = (fps: number) => `import { Composition, Mask, Title, Track } from "@uberscene/kit";
export default function Video() {
  return (
    <Composition fps={${fps}} width={640} height={360}>
      <Track id="t" layout="free">
        <Title id="a" start={1} duration={3} transform={{ opacity: [{ at: 0, value: 0 }, { at: 1, value: 1 }] }}>
          A
          <Mask id="m1" shape={{ rect: { x: 0, y: 0, width: 1, height: 1 } }} opacity={[{ at: 0, value: 0 }, { at: 1, value: 1, easing: "easeOut" }]} />
          <Mask id="m2" type="drawn" mode="intersect" feather={{ type: "wiggle", amount: 2, base: 4 }}
            path={{ points: [{ at: 0, value: ${square(0)} }, { at: 2, value: ${square(200)} }] }} />
          <Mask id="m3" shape={{ rect: { x: 0, y: 0, width: 0.5, height: 1 } }} />
        </Title>
        <Title id="b" start={0} duration={2}>B</Title>
      </Track>
    </Composition>
  );
}
`;
const maskedExecutor = (fps = 30) =>
  new Executor({ tree: collectModule(loadModule(masked(fps)) as never), manifest: { assets: {} } });
const at = (lanes: ReturnType<typeof timelineLanesOf>, element: string, path: string) =>
  lanes.find((l) => l.element === element && l.path === path);

describe("a mask's key lanes", () => {
  it("come after the element's own, a lane per keyed value of each mask, named for the mask", () => {
    const state = maskedExecutor().state();
    expect(state.errors).toEqual([]);
    expect(keyedChildrenOf(state, "a")).toEqual(["m1", "m2", "m3"]);
    expect(lanesOf(state, "a").map((l) => [l.element, l.path])).toEqual([["a", "transform.opacity"]]);
    const lanes = timelineLanesOf(state, "a");
    expect(lanes.map((l) => [l.element, l.path, l.label])).toEqual([
      ["a", "transform.opacity", "opacity"],
      ["m1", "opacity", "m1 · opacity"],
      ["m2", "path.points", "m2 · points"],
      ["m2", "feather", "m2 · feather"],
    ]);
    // Each key is drawn where it plays: the title starts at 1 s.
    expect(at(lanes, "m1", "opacity")!.keys).toEqual([
      { at: 0, time: 1, value: 0, easing: "linear" },
      { at: 1, time: 2, value: 1, easing: "easeOut" },
    ]);
    expect(at(lanes, "m2", "path.points")!.keys.map((k) => [k.at, k.time, Array.isArray(k.value)])).toEqual([
      [0, 1, true],
      [2, 3, true],
    ]);
    expect(at(lanes, "m2", "feather")!.generator).toMatchObject({ type: "wiggle", amount: 2 });
  });

  it("are left out for an element whose held items take no keys of their own", () => {
    const state = maskedExecutor().state();
    expect(keyedChildrenOf(state, "b")).toEqual([]);
    expect(timelineLanesOf(state, "b")).toEqual(lanesOf(state, "b"));
    // The title's own keys are items it holds too, but they are not a mask.
    expect(keyedChildrenOf(state, "a")).not.toContain("a.transform.opacity.0");
  });

  it("write a key on the element's clock, on the frame nearest the playhead", () => {
    for (const fps of [24, 29.97, 30]) {
      const state = maskedExecutor(fps).state();
      const { rate } = state.composition;
      const frameStart = Math.round(1.51 * (rate.num / rate.den)) / (rate.num / rate.den);
      expect(Math.abs(keyTime(state, "m1", "opacity", 1.51) - (frameStart - 1))).toBeLessThan(1e-9);
      expect(keyTime(state, "m1", "opacity", 1.51)).toBe(keyTime(state, "a", "transform.opacity", 1.51));
      expect(keyTime(state, "m1", "opacity", 0.5)).toBe(0);
    }
  });

  it("add, move, update and remove a mask's key through the sdk, on the mask's id", () => {
    const ex = maskedExecutor();
    const lane = () => at(timelineLanesOf(ex.state(), "a"), "m1", "opacity")!;
    const t = keyTime(ex.state(), "m1", "opacity", 1.5);
    expect(t).toBe(0.5);
    const value = valueAt(ex.state(), "m1", "opacity", t, lane()) as number;
    expect(value).toBeGreaterThan(0);
    expect(value).toBeLessThan(1);
    expect(ex.execute({ type: "key/add", params: { id: "m1", path: "opacity", at: t, value } }).ok).toBe(true);
    expect(lane().keys.map((k) => k.at)).toEqual([0, 0.5, 1]);
    const to = keyTime(ex.state(), "m1", "opacity", 3);
    expect(ex.execute({ type: "key/move", params: { id: "m1", path: "opacity", at: 1, to } }).ok).toBe(true);
    expect(lane().keys.map((k) => [k.at, k.time])).toEqual([
      [0, 1],
      [0.5, 1.5],
      [2, 3],
    ]);
    const update = { id: "m1", path: "opacity", at: 0.5, value: 0.25, easing: "easeIn" };
    expect(ex.execute({ type: "key/update", params: update as never }).ok).toBe(true);
    expect(lane().keys[1]).toMatchObject({ at: 0.5, value: 0.25, easing: "easeIn" });
    expect(ex.execute({ type: "key/remove", params: { id: "m1", path: "opacity", at: 0.5 } }).ok).toBe(true);
    expect(lane().keys.map((k) => k.at)).toEqual([0, 2]);
  });

  it("holds a drawn mask's outline between its keys, point by point", () => {
    const state = maskedExecutor().state();
    const lane = at(timelineLanesOf(state, "a"), "m2", "path.points")!;
    const mid = valueAt(state, "m2", "path.points", 1, lane) as { x: number; y: number }[];
    expect(mid).toHaveLength(4);
    expect(mid[0]!.x).toBeCloseTo(100);
    // Unkeyed, a mask's opacity is its schema's 1.
    expect(valueAt(state, "m3", "opacity", 0)).toBe(1);
  });
});

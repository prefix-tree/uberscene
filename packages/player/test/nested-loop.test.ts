import { buildSourceIndex, collectModule, loadModule, type ResolvedState, resolve } from "@uberscene/sdk";

import { buildAudioPlan } from "../src/model/audio-plan";
import { buildFramePlan } from "../src/model/frame-plan";
import { makeNestedResolver } from "../src/nested";
import { fixtureManifest } from "./helpers/state";

// A <Nested> with `loop` plays its scene again for as long as it lasts: the scene time each frame draws folds into
// the scene's length, starting over each pass, or going back on every other for alternate.

const file = (loop: string) => `import { Composition, Nested, Shape, Track } from "@uberscene/kit";

function Cycle() {
  return (
    <Track id="t" layout="free">
      <Shape id="dot" type="circle" start={0} duration={1} width={20} height={20} />
    </Track>
  );
}

export default function Video() {
  return (
    <Composition fps={24} width={200} height={200}>
      <Track id="main">
        <Nested id="walk" of={Cycle} duration={6} ${loop} />
      </Track>
    </Composition>
  );
}
`;

function sceneTimes(loop: string, times: readonly number[]): number[] {
  const text = file(loop);
  const state: ResolvedState = resolve(
    collectModule(loadModule(text) as never, {}, { index: buildSourceIndex(text) }),
    fixtureManifest,
  );
  expect(state.errors).toEqual([]);
  const nested = makeNestedResolver(() => state);
  return times.map((t) => {
    const op = buildFramePlan(state, t, nested).ops.find((o) => o.kind === "nested");
    return (op as { nested: { time: number } }).nested.time;
  });
}

describe("a looped nested scene", () => {
  it("plays a 1 s scene six times on a 6 s element", () => {
    const starts = [0, 1, 2, 3, 4, 5];
    expect(sceneTimes("loop", starts)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(
      sceneTimes(
        "loop",
        starts.map((s) => s + 0.25),
      ),
    ).toEqual([0.25, 0.25, 0.25, 0.25, 0.25, 0.25]);
  });

  it("goes back on every other pass for alternate", () => {
    const [a, b, c] = sceneTimes('loop={{ direction: "alternate" }}', [0.25, 1.25, 2.25]);
    expect(a).toBe(0.25);
    expect(b).toBeCloseTo(0.75, 9);
    expect(c).toBe(0.25);
  });

  it("starts the scene at its in, and folds the pass from there", () => {
    expect(sceneTimes("in={0.5} out={1} loop", [0, 0.25, 0.5, 0.75])).toEqual([0.5, 0.75, 0.5, 0.75]);
  });
});

// A nested scene is heard: its sound plays through its stretch of the timeline, once per pass when it loops.
const sounding = (loop: string) => `import { Audio, Composition, Nested, Track } from "@uberscene/kit";
function Beat() {
  return <Track id="t"><Audio id="hit" src="asset:bed" in={10} out={11} /></Track>;
}
export default function Video() {
  return (
    <Composition fps={24} width={200} height={200}>
      <Track id="main"><Nested id="walk" of={Beat} ${loop} /></Track>
    </Composition>
  );
}
`;

function heard(loop: string) {
  const text = sounding(loop);
  const state: ResolvedState = resolve(
    collectModule(loadModule(text) as never, {}, { index: buildSourceIndex(text) }),
    fixtureManifest,
  );
  expect(state.errors).toEqual([]);
  return buildAudioPlan(
    state,
    0,
    10,
    makeNestedResolver(() => state),
  );
}

describe("a nested scene's sound", () => {
  it("is heard, over the scene's own length", () => {
    const plan = heard("");
    expect(plan.map((o) => [o.id, o.compStart, o.compEnd])).toEqual([["walk/hit", 0, 1]]);
  });

  it("is heard once per pass of a loop", () => {
    const plan = heard("duration={6} loop");
    expect(plan.map((o) => [o.compStart, o.compEnd])).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
    ]);
    expect(new Set(plan.map((o) => o.id)).size).toBe(6);
    expect(plan.every((o) => o.reverse === undefined)).toBe(true);
  });

  it("plays backward on alternate's way back", () => {
    const plan = heard('duration={3} loop={{ direction: "alternate" }}');
    expect(plan.map((o) => o.reverse === true)).toEqual([false, true, false]);
  });
});

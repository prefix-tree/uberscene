import { buildSourceIndex, collectModule, loadModule, type ResolvedState, resolve } from "@uberscene/sdk";

import { buildFramePlan } from "../src/model/frame-plan";
import { makeNestedResolver } from "../src/nested";
import { fixtureManifest } from "./helpers/state";

// A <Nested> with `loop` plays its scene again for as long as it lasts: the scene time each frame draws folds into
// the scene's length, starting over each pass, or going back on every other for pingpong.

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

  it("goes back on every other pass for pingpong", () => {
    const [a, b, c] = sceneTimes('loop={{ mode: "pingpong" }}', [0.25, 1.25, 2.25]);
    expect(a).toBe(0.25);
    expect(b).toBeCloseTo(0.75, 9);
    expect(c).toBe(0.25);
  });

  it("runs on past the scene's end without loop, as before", () => {
    expect(sceneTimes("", [0.25, 1.25, 5.25])).toEqual([0.25, 1.25, 5.25]);
  });
});

import { describe, expect, it } from "vitest";

import { buildSourceIndex, collectModule, loadModule, resolve } from "@uberscene/sdk";
import { loopedSeconds, loopModeOf, loopPasses } from "@uberscene/sdk/resolver";

import { fixtureExecutor, manifest } from "./helpers";

// A `<Nested>` with `loop` plays its scene again for as long as it lasts (its picture folds the time; see the player's
// `nestedSourceTime`). Here: the prop, its place among what can block writing the scene out, and the fold itself.

describe("a nested scene as a source", () => {
  it("plays its scene, as long as the scene with no duration written", () => {
    const exec = fixtureExecutor();
    exec.execute({ type: "element/update", params: { id: "n1", props: { duration: undefined } } });
    const n1 = exec.state().items.get("n1")!;
    expect(exec.state().errors.filter((e) => e.id === "n1")).toEqual([]);
    expect(n1.source).toMatchObject({ in: 0, out: 3, speed: 1, asset: "nested:n1" });
    expect(n1.range.duration.toSeconds()).toBe(3);
  });

  it("reads in and out", () => {
    const exec = fixtureExecutor();
    exec.execute({ type: "element/update", params: { id: "n1", props: { duration: undefined, in: 1, out: 2 } } });
    const n1 = exec.state().items.get("n1")!;
    expect(n1.source).toMatchObject({ in: 1, out: 2 });
    expect(n1.range.duration.toSeconds()).toBe(1);
  });

  it("is refused past the scene's end, as a clip is past its file's", () => {
    const exec = fixtureExecutor();
    const r = exec.execute({ type: "element/update", params: { id: "n1", props: { duration: 9 } } });
    expect(r.errors?.[0]?.message).toContain("TRIM_PAST_SOURCE on n1");
  });
});

describe("a looped nested scene", () => {
  it("keeps one pass as its source and lasts as long as written, past the scene's end", () => {
    const exec = fixtureExecutor();
    exec.execute({ type: "element/update", params: { id: "n1", props: { duration: 9, loop: true } } });
    const n1 = exec.state().items.get("n1")!;
    expect(exec.state().errors.filter((e) => e.id === "n1")).toEqual([]);
    expect(n1.source).toMatchObject({ in: 0, out: 3, loop: "repeat" });
    expect(n1.range.duration.toSeconds()).toBe(9);
  });

  it("fills with its pass kept", () => {
    const text = `import { Clip, Composition, Nested, Track } from "@uberscene/kit";
function Cycle() {
  return <Track id="t"><Clip id="shot" src="asset:city" in={0} out={1} /></Track>;
}
export default function Video() {
  return (
    <Composition fps={30} width={1920} height={1080}>
      <Track id="main"><Clip id="long" src="asset:city" in={0} out={6} /></Track>
      <Track id="over" layout="free"><Nested id="walk" of={Cycle} start={0} duration="fill" loop={{ mode: "pingpong" }} /></Track>
    </Composition>
  );
}`;
    const state = resolve(collectModule(loadModule(text) as never, {}, { index: buildSourceIndex(text) }), manifest);
    expect(state.errors).toEqual([]);
    const walk = state.items.get("walk")!;
    expect(walk.source).toMatchObject({ in: 0, out: 1, loop: "pingpong" });
    expect(walk.range.duration.toSeconds()).toBe(6);
  });

  it("takes loop as true or a mode, and lasts as long as written", () => {
    for (const loop of [true, { mode: "pingpong" }]) {
      const exec = fixtureExecutor();
      const r = exec.execute({ type: "element/update", params: { id: "n1", props: { duration: 18, loop } } });
      expect(r.ok ? [] : r.errors).toEqual([]);
      expect(exec.state().errors.filter((e) => e.id === "n1")).toEqual([]);
      expect(exec.state().items.get("n1")!.range.duration.toSeconds()).toBe(18);
    }
  });

  it("refuses a mode it does not know", () => {
    const exec = fixtureExecutor();
    const r = exec.execute({ type: "element/update", params: { id: "n1", props: { loop: { mode: "bounce" } } } });
    expect(r.errors?.[0]?.message).toContain("n1.loop");
  });

  it("cannot be written out into the file", () => {
    const exec = fixtureExecutor();
    exec.execute({ type: "element/update", params: { id: "n1", props: { loop: true } } });
    const r = exec.execute({ type: "nested/extract", params: { id: "n1" } });
    expect(r.errors?.[0]?.code).toBe("INVALID_PARAMS");
    expect(r.errors?.[0]?.message).toContain("n1.loop");
  });
});

describe("loop times", () => {
  const repeat = { in: 0, out: 1, loop: "repeat" as const };
  const pingpong = { in: 0, out: 1, loop: "pingpong" as const };

  it("reads the mode a prop names", () => {
    expect(loopModeOf(true)).toBe("repeat");
    expect(loopModeOf({ mode: "pingpong" })).toBe("pingpong");
    expect(loopModeOf(undefined)).toBeUndefined();
    expect(loopModeOf(false)).toBeUndefined();
  });

  it("folds into one pass, exactly at the pass's start", () => {
    expect(loopedSeconds(repeat, 0.25)).toBe(0.25);
    expect(loopedSeconds(repeat, 1)).toBe(0);
    expect(loopedSeconds(repeat, 5.25)).toBe(0.25);
    // A pass of 1/24 s ten times over at 24 fps starts on its own first moment each time.
    const frame = { in: 0, out: 1 / 24, loop: "repeat" as const };
    expect(loopedSeconds(frame, 10 / 24)).toBe(0);
    expect(loopedSeconds({ in: 2, out: 3, loop: "repeat" }, 4.5)).toBe(2.5);
    // With no loop, the source just runs on.
    expect(loopedSeconds({ in: 0, out: 1 }, 1.5)).toBe(1.5);
  });

  it("plays every other pass backward for pingpong", () => {
    expect(loopedSeconds(pingpong, 0.25)).toBe(0.25);
    expect(loopedSeconds(pingpong, 1.25)).toBeCloseTo(0.75, 9);
    expect(loopedSeconds(pingpong, 2.25)).toBe(0.25);
    // The backward pass starts on the pass's last moment, not past its end.
    expect(loopedSeconds(pingpong, 1)).toBeLessThan(1);
    expect(loopedSeconds(pingpong, 1)).toBeCloseTo(1, 9);
  });

  it("lists the passes a stretch crosses", () => {
    expect(loopPasses(pingpong, 0.5, 2.5)).toEqual([
      { index: 0, from: 0.5, to: 1, start: 0, backward: false },
      { index: 1, from: 1, to: 2, start: 1, backward: true },
      { index: 2, from: 2, to: 2.5, start: 2, backward: false },
    ]);
    expect(loopPasses(repeat, 0, 6)).toHaveLength(6);
    expect(loopPasses({ in: 0, out: 1 }, 0, 6)).toEqual([{ index: 0, from: 0, to: 6, start: 0, backward: false }]);
  });
});

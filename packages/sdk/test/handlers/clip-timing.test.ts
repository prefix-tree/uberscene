import { describe, expect, it } from "vitest";

import { buildSourceIndex, collectModule, Executor } from "@uberscene/sdk";

import * as sample from "../../fixtures/sample";
import { fixtureExecutor, fixtureText, manifest, round, seconds, serialize } from "../helpers";

describe("clip timing", () => {
  it("trim → undo restores the state and keeps the inverse in the log", () => {
    const exec = fixtureExecutor();
    const before = serialize(exec.state());
    const r = exec.execute({ type: "clip/trim", params: { id: "c2", edge: "out", value: 4.4 } });
    expect(r.ok).toBe(true);
    const after = exec.state();
    // c2 slows to half speed at 2 s and holds 0.5 s, so 4.4 source seconds take 7.8 s plus the hold.
    expect(after.items.get("c2")?.range.end.toSeconds()).toBeCloseTo(13.3);
    expect(after.items.get("g1")?.range.start.toSeconds()).toBeCloseTo(13.3);
    expect(after.items.get("c3")?.range.start.toSeconds()).toBeCloseTo(14.3);
    expect(after.items.get("l1")?.range.start.toSeconds()).toBe(5);
    expect(exec.undo()?.ok).toBe(true);
    expect(serialize(exec.state())).toEqual(before);
    expect(exec.log().net.get("c2")?.props.get("duration")).toBe(3.5);
    expect(exec.redo()?.ok).toBe(true);
    expect(exec.state().items.get("c2")?.range.end.toSeconds()).toBeCloseTo(13.3);
  });

  it("trims a word reference to seconds and refuses out-of-range values", () => {
    const exec = fixtureExecutor();
    expect(exec.execute({ type: "clip/trim", params: { id: "c1", edge: "out", value: "word:12.end" } }).ok).toBe(true);
    expect(exec.state().items.get("c1")?.source?.out).toBe(5.5);
    const bad = exec.execute({ type: "clip/trim", params: { id: "c1", edge: "out", value: 99 } });
    expect(bad.ok).toBe(false);
    expect(bad.errors?.[0]?.code).toBe("OUT_OF_BOUNDS");
  });

  it.each([
    { edge: "in", value: "word:3", end: 24, next: 26 },
    { edge: "out", value: 7, end: 27, next: 29 },
  ] as const)("ripple trims the $edge edge, preserving the gap and anchors", ({ edge, value, end, next }) => {
    const exec = fixtureExecutor();
    expect(
      exec.execute({
        type: "clip/add",
        params: { id: "first", trackId: "music", src: "asset:interview", place: { start: 20 }, in: 0, out: 6 },
      }).ok,
    ).toBe(true);
    expect(
      exec.execute({
        type: "clip/add",
        params: { id: "next", trackId: "music", src: "asset:city", place: { start: 28 }, in: 0, out: 2 },
      }).ok,
    ).toBe(true);
    expect(
      exec.execute({
        type: "clip/add",
        params: { id: "anchored", trackId: "music", src: "asset:city", place: { anchor: "next", offset: 0.5 }, out: 1 },
      }).ok,
    ).toBe(true);
    const before = serialize(exec.state());
    const startOf = (id: string) => exec.state().items.get(id)?.range.start.toSeconds();

    expect(exec.execute({ type: "clip/rippleTrim", params: { id: "first", edge, value } }).ok).toBe(true);
    expect(seconds(exec.state().items.get("first"))).toMatchObject({ start: 20, end });
    expect(startOf("next")).toBe(next);
    expect(startOf("anchored")).toBe(next + 0.5);
    expect(startOf("a1")).toBe(0);
    expect(startOf("c3")).toBe(10);
    const after = serialize(exec.state());
    expect(exec.undo()?.ok).toBe(true);
    expect(serialize(exec.state())).toEqual(before);
    expect(exec.redo()?.ok).toBe(true);
    expect(serialize(exec.state())).toEqual(after);
  });

  it("ripple trims a sequence exactly like a plain trim", () => {
    const ripple = fixtureExecutor();
    const plain = fixtureExecutor();
    const before = serialize(ripple.state());
    const params = { id: "c2", edge: "out", value: 4.4 } as const;
    expect(ripple.execute({ type: "clip/rippleTrim", params }).ok).toBe(true);
    expect(plain.execute({ type: "clip/trim", params }).ok).toBe(true);
    expect(serialize(ripple.state())).toEqual(serialize(plain.state()));
    expect(ripple.undo()?.ok).toBe(true);
    expect(serialize(ripple.state())).toEqual(before);
  });

  it("can undo a ripple trim without rewriting the trimmed element's locked start", () => {
    const index = buildSourceIndex(
      fixtureText.replace('id="a1" src="asset:bed" start={0}', 'id="a1" src="asset:bed" start={1 - 1}'),
    );
    const exec = new Executor({ tree: collectModule(sample, {}, { index }), manifest, now: () => 0 });
    const before = serialize(exec.state());
    expect(exec.state().items.get("a1")?.lockedProps).toContain("start");
    expect(exec.execute({ type: "clip/rippleTrim", params: { id: "a1", edge: "out", value: 3 } }).ok).toBe(true);
    expect(exec.state().items.get("a1")?.range.end.toSeconds()).toBe(3);
    expect(exec.undo()?.ok).toBe(true);
    expect(serialize(exec.state())).toEqual(before);
  });

  it("splits with speed and children, then merges back", () => {
    const exec = fixtureExecutor();
    const before = serialize(exec.state());
    expect(exec.execute({ type: "clip/split", params: { id: "c3", at: 11, newId: "c3_b" } }).ok).toBe(true);
    const s = exec.state();
    expect(seconds(s.items.get("c3"))).toMatchObject({ start: 10, end: 11 });
    expect(round(s.items.get("c3")?.source?.out ?? 0)).toBe(22.2);
    expect(seconds(s.items.get("c3_b"))).toMatchObject({ start: 11 });
    expect(round(s.items.get("c3_b")?.source?.in ?? 0)).toBe(22.2);
    expect(s.items.get("st1")?.range.start.toSeconds()).toBe(10);
    expect(exec.undo()?.ok).toBe(true);
    expect(serialize(exec.state())).toEqual(before);
  });

  it("split moves keyframes after the cut to the right half", () => {
    const exec = fixtureExecutor();
    expect(exec.execute({ type: "clip/split", params: { id: "c1", at: 0.25, newId: "c1_b" } }).ok).toBe(true);
    const s = exec.state();
    // The fade-in's second key, at 0.5 s, is the second half's, 0.25 s into it; the first half ends on the cut.
    const opacity = (id: string) =>
      (s.tree.byId.get(id)?.props.transform as { opacity?: unknown } | undefined)?.opacity;
    expect(opacity("c1")).toEqual([
      { at: 0, value: 0, easing: "easeOutCubic" },
      { at: 0.25, value: expect.any(Number) },
    ]);
    expect(opacity("c1_b")).toEqual([
      { at: 0, value: expect.any(Number), easing: "easeOutCubic" },
      { at: 0.25, value: 1 },
    ]);
    expect(seconds(s.items.get("c1_b.transform.opacity.1"))).toMatchObject({ parent: "c1_b", start: 0.5 });
    expect(s.items.get("mk1_b")?.parent).toBe("c1_b");
  });

  it("slip keeps the timeline and moves the source window", () => {
    const exec = fixtureExecutor();
    expect(exec.execute({ type: "clip/slip", params: { id: "c3", delta: 1 } }).ok).toBe(true);
    const c3 = exec.state().items.get("c3")!;
    expect(c3.range.start.toSeconds()).toBe(10);
    expect(round(c3.source!.in)).toBe(22.2);
    expect(round(c3.source!.out)).toBe(27.2);
  });

  it("roll moves the cut between two source clips without changing total length", () => {
    const exec = fixtureExecutor();
    exec.execute({ type: "element/remove", params: { id: "g1" } });
    exec.execute({ type: "transition/remove", params: { transitionId: "x1" } });
    // Roll moves source edges at the clip's constant speed; take c2's ramp and hold off.
    exec.execute({ type: "key/setAll", params: { id: "c2", path: "speed", keys: [] } });
    exec.execute({ type: "freeze/setAll", params: { id: "c2", freezes: [] } });
    const total = exec.state().composition.duration;
    expect(exec.execute({ type: "clip/roll", params: { leftId: "c2", rightId: "c3", delta: 0.5 } }).ok).toBe(true);
    const s = exec.state();
    expect(s.items.get("c2")?.range.end.toSeconds()).toBeCloseTo(9.5);
    expect(s.items.get("c3")?.range.start.toSeconds()).toBeCloseTo(9.5);
    expect(s.composition.duration).toBeCloseTo(total);
  });

  it("validates locked tracks and locked props", () => {
    const exec = fixtureExecutor();
    exec.execute({ type: "track/setFlag", params: { trackId: "main", flag: "locked", value: true } });
    const r = exec.execute({ type: "clip/trim", params: { id: "c2", edge: "out", value: 4 } });
    expect(r.errors?.[0]?.code).toBe("TRACK_LOCKED");
    // `style.color` reads the file's `accent`: bound, so writable; `style.size` written as an expression locks.
    const bound = exec.execute({
      type: "element/update",
      params: { id: "t1", props: { style: { color: "#fff", size: 64 } } },
    });
    expect(bound.ok).toBe(true);
    const index = buildSourceIndex(fixtureText.replace("size: 64", "size: 32 + 32"));
    const locked = new Executor({ tree: collectModule(sample, {}, { index }), manifest, now: () => 0 }).execute({
      type: "element/update",
      params: { id: "t1", props: { style: { color: "#ff5a1f", size: 40 } } },
    });
    expect(locked.errors?.[0]?.code).toBe("LOCKED_PROP");
  });
});

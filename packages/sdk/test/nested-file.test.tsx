import { describe, expect, it } from "vitest";

import { Composition, Nested, Shape, Title, Track } from "@uberscene/kit";
import { collect, Executor, resolve } from "@uberscene/sdk";
import { isOwnComposition, type ResolvedState, resolveScene, type SceneFn, sceneArgs } from "@uberscene/sdk/resolver";

import { manifest } from "./helpers";

// A `<Nested>` whose scene returns a whole `<Composition>` (another file's default export) is that composition at its
// own size and rate, fitted like a clip of that size; one whose scene returns tracks is drawn in the outer frame, as
// it always was. `props` is what the scene is called with.

/** What the last call of each scene was given. */
const calls: Record<string, unknown>[] = [];

/** Another file's default export: a 100x200 composition at 24 fps, 2.5 s long, or 4 s with `long`. */
function Band({ label = "band", long = false }: { label?: string; long?: boolean }) {
  calls.push({ label, long });
  return (
    <Composition fps={24} width={100} height={200}>
      <Track id="marks" layout="free">
        <Shape id="dot" start={0} duration={long ? 4 : 2.5} type="rectangle" width={10} height={10} />
        <Title id="name" start={0} duration={1}>
          {label}
        </Title>
      </Track>
    </Composition>
  );
}

/** A scene of tracks, which reads the nested element's own props. */
function Tracks(props: Record<string, unknown>) {
  calls.push(props);
  return (
    <Track id="inside" layout="free">
      <Shape id="box" start={0} duration={3} type="rectangle" width={10} height={10} />
    </Track>
  );
}

const outer = (nested: React.ReactNode): ResolvedState =>
  resolve(
    collect(
      <Composition fps={30} width={320} height={180}>
        <Track id="over" layout="free">
          {nested}
        </Track>
      </Composition>,
    ),
    manifest,
  );

const sceneOf = (state: ResolvedState, id: string): ResolvedState => {
  const props = state.items.get(id)!.props as Readonly<Record<string, unknown>>;
  return resolveScene(props.of as SceneFn, props, state.composition, state.manifest);
};

describe("a nested scene that is a whole composition", () => {
  it("is resolved at its own size and rate", () => {
    const state = outer(<Nested id="band" of={Band} start={0} />);
    expect(state.errors).toEqual([]);
    const scene = sceneOf(state, "band");
    expect(scene.errors).toEqual([]);
    expect(isOwnComposition(scene)).toBe(true);
    expect(scene.composition).toMatchObject({ width: 100, height: 200, fps: 24, rate: { num: 24, den: 1 } });
    expect(scene.composition.duration).toBe(2.5);
    expect(scene.items.get("name")?.text).toBe("band");
  });

  it("plays as an asset of that size, rate and length", () => {
    const state = outer(<Nested id="band" of={Band} start={0} />);
    expect(state.manifest.assets["nested:band"]).toEqual({
      id: "nested:band",
      kind: "video",
      duration: 2.5,
      fps: 24,
      width: 100,
      height: 200,
    });
    const band = state.items.get("band")!;
    expect(band.source).toMatchObject({ in: 0, out: 2.5, speed: 1, asset: "nested:band" });
    expect(band.range.duration.toSeconds()).toBe(2.5);
  });

  it("reads in and out in the scene's own seconds, whatever the two frame rates", () => {
    // Frame 13 to frame 37 of the scene's 24 a second: a second, which is 30 of the outer frames.
    const state = outer(<Nested id="band" of={Band} start={0} in={13 / 24} out={37 / 24} />);
    expect(state.errors).toEqual([]);
    const band = state.items.get("band")!;
    expect(band.source).toMatchObject({ in: 13 / 24, out: 37 / 24 });
    expect(band.range.duration.toSeconds()).toBe(1);
  });

  it("is refused past the scene's own end", () => {
    const state = outer(<Nested id="band" of={Band} start={0} in={2} duration={1} />);
    expect(state.errors.map((e) => `${e.code} ${e.id}`)).toEqual(["TRIM_PAST_SOURCE band"]);
  });

  it("keeps a scene of tracks in the outer frame", () => {
    const state = outer(<Nested id="plain" of={Tracks} start={0} />);
    const scene = sceneOf(state, "plain");
    expect(scene.errors).toEqual([]);
    expect(isOwnComposition(scene)).toBe(false);
    expect(scene.composition).toMatchObject({ width: 320, height: 180, fps: 30 });
    expect(state.manifest.assets["nested:plain"]).toMatchObject({ duration: 3, fps: 30, width: 320, height: 180 });
  });
});

describe("the props a scene is called with", () => {
  it("are the nested element's `props` when it has them", () => {
    const state = outer(<Nested id="band" of={Band} props={{ label: "hello", long: true }} start={0} />);
    expect(state.errors).toEqual([]);
    expect(state.items.get("band")?.range.duration.toSeconds()).toBe(4);
    expect(sceneOf(state, "band").items.get("name")?.text).toBe("hello");
    expect(sceneArgs(state.items.get("band")!.props)).toEqual({ label: "hello", long: true });
  });

  it("are its own props, without `of` and `id`, when it has none", () => {
    const state = outer(<Nested id="plain" of={Tracks} start={0} duration={2} />);
    calls.length = 0;
    sceneOf(state, "plain");
    expect(calls.at(-1)).toMatchObject({ start: 0, duration: 2 });
    expect(calls.at(-1)).not.toHaveProperty("of");
    expect(calls.at(-1)).not.toHaveProperty("id");
  });

  it("are `props` alone when written: the element's own props are not passed as well", () => {
    const state = outer(<Nested id="plain" of={Tracks} props={{ tone: "warm" }} start={0} duration={2} />);
    calls.length = 0;
    sceneOf(state, "plain");
    expect(calls.at(-1)).toEqual({ tone: "warm" });
  });

  it("must be a plain object", () => {
    const state = outer(<Nested id="plain" of={Tracks} props={"warm" as never} start={0} />);
    expect(state.errors.map((e) => `${e.code} ${e.id}.${e.prop}`)).toEqual(["SCHEMA plain.props"]);
  });
});

describe('of="file:…"', () => {
  it("is an error that names the fix", () => {
    const state = outer(<Nested id="band" of={"file:../clip-band.tsx" as never} start={0} duration={1} />);
    const error = state.errors.find((e) => e.id === "band" && e.prop === "of");
    expect(error?.code).toBe("SCHEMA");
    expect(error?.message).toBe(
      `of="file:../clip-band.tsx" is not read: import the file's default export and write of={Name}`,
    );
  });
});

describe("nested/extract", () => {
  const executor = (nested: React.ReactNode): Executor =>
    new Executor({
      tree: collect(
        <Composition fps={30} width={320} height={180}>
          <Track id="over" layout="free">
            {nested}
          </Track>
        </Composition>,
      ),
      manifest,
      now: () => 0,
    });

  it("refuses a scene that is a composition of its own, and says why", () => {
    const exec = executor(<Nested id="band" of={Band} start={0} />);
    const r = exec.execute({ type: "nested/extract", params: { id: "band" } });
    expect(r.ok).toBe(false);
    expect(r.errors?.[0]?.message).toBe(
      'the scene of "band" is a composition of its own (100x200 at 24 fps): its elements are placed in that frame and timed at that rate, so they cannot be written into this one',
    );
    expect(exec.state().items.has("band")).toBe(true);
  });

  it("still writes out a scene of tracks, called with its `props`", () => {
    const exec = executor(<Nested id="plain" of={Tracks} props={{ tone: "warm" }} start={0} />);
    const r = exec.execute({ type: "nested/extract", params: { id: "plain" } });
    expect(r.errors).toBeUndefined();
    expect(exec.state().items.has("plain")).toBe(false);
    expect(exec.state().items.get("plain-box")?.kind).toBe("shape");
  });
});

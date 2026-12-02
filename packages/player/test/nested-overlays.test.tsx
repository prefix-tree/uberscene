import type { ReactNode } from "react";

import { Clip, Composition, Layer, Nested, Title, Track } from "@uberscene/kit";
import { collect, type ResolvedState, resolve } from "@uberscene/sdk/resolver";

import { makeNestedResolver } from "../src/nested";
import { mountPlayer } from "./helpers/react";
import { DEFAULT_MANIFEST } from "./helpers/state";
import { buildFramePlan, matrixToCss, trackBands } from "./internal";

/** A scene with footage and, from 0.3 s of its own time, a title. */
function Card() {
  return (
    <>
      <Track id="card-bg">
        <Clip id="card-shot" src="asset:a" in={0} out={4} />
      </Track>
      <Track id="card-text" layout="free">
        <Title id="hello" start={0.3} duration={2}>
          Inside
        </Title>
      </Track>
    </>
  );
}

/** A scene whose free code is a layer's. */
function Free() {
  return (
    <Track id="free" layout="free">
      <Layer id="fx" start={0} duration={2}>
        <span data-free="">free code</span>
      </Layer>
    </Track>
  );
}

/** A scene with footage alone. */
function Plain() {
  return (
    <Track id="plain-bg">
      <Clip id="plain-shot" src="asset:a" in={0} out={4} />
    </Track>
  );
}

const resolved = (tracks: ReactNode): ResolvedState =>
  resolve(
    collect(
      <Composition fps={30} width={960} height={540}>
        {tracks}
      </Composition>,
    ),
    DEFAULT_MANIFEST,
  );

/** Footage, a nested scene scaled to half over it, a title of the same id as the scene's, and footage above. */
const file = (scene: typeof Card, above = false) =>
  resolved(
    <>
      <Track id="main">
        <Clip id="talk" src="asset:a" in={0} out={4} />
      </Track>
      <Track id="nest" layout="free">
        <Nested id="card" of={scene} start={1} duration={3} transform={{ scale: 0.5 }} />
      </Track>
      <Track id="titles" layout="free">
        <Title id="hello" start={0} duration={4}>
          Outside
        </Title>
      </Track>
      {above && (
        <Track id="cutout" layout="free">
          <Clip id="speaker" src="asset:a" start={0} in={0} out={4} />
        </Track>
      )}
    </>,
  );

describe("overlays inside a nested scene", () => {
  it("draws the scene's title inside the nested element, at its place and at the scene's own time", async () => {
    const state = file(Card);
    const m = await mountPlayer(state);
    // Outer 1.0 is the scene's 0: its title (from 0.3) is not on yet, though it would be at the outer time.
    await m.seek(1);
    expect(m.container.querySelector('[data-nested="card"]')).not.toBeNull();
    expect(m.container.querySelector('[data-el="card/hello"]')).toBeNull();
    // Outer 1.5 is the scene's 0.5.
    await m.seek(1.5);
    const inner = m.container.querySelector('[data-el="card/hello"][data-kind="title"]') as HTMLElement;
    expect(inner?.textContent).toBe("Inside");
    // The outer title of the same id is its own element.
    expect(m.container.querySelector('[data-el="hello"]')?.textContent).toBe("Outside");
    expect(m.container.querySelector('[data-track="card/card-text"]')).not.toBeNull();

    // The box it sits in is where the canvas paints the scene's footage, the scene at its own size scaled into it.
    const op = buildFramePlan(state, 1.5, m.ref.core.resolveNested).ops.find((o) => o.id === "card")!;
    expect(op.kind).toBe("nested");
    const wrapper = m.container.querySelector('[data-nested="card"]') as HTMLElement;
    expect(wrapper.contains(inner)).toBe(true);
    const placedBox = wrapper.firstElementChild as HTMLElement;
    expect(placedBox.style.transform).toBe(matrixToCss(op.matrix));
    expect(placedBox.style.width).toBe(`${op.rect.w}px`);
    expect(placedBox.style.overflow).toBe("hidden");
    const sceneBox = placedBox.firstElementChild as HTMLElement;
    expect(sceneBox.style.width).toBe("960px");
    expect(sceneBox.style.transform).toBe(`scale(${op.rect.w / 960}, ${op.rect.h / 540})`);
    // The scale is in the op's matrix and the scene box's scale, not in the title's own transform as well.
    expect(op.rect.w).toBe(960);
    expect(op.matrix.a).toBeCloseTo(0.5);
    await m.unmount();
  });

  it("gives the canvas the scene state the DOM draws from", async () => {
    const state = file(Card);
    const m = await mountPlayer(state);
    const card = state.items.get("card")!;
    const plan = m.ref.core.compositor.plan(1.5);
    expect(plan.ops.find((o) => o.id === "card")?.nested?.state).toBe(m.ref.core.resolveNested(card));
    await m.unmount();
  });
});

describe("layers inside a nested scene", () => {
  it("draws a layer's interior, taken from the scene's own element tree", async () => {
    const state = resolved(
      <Track id="nest" layout="free">
        <Nested id="a" of={Free} start={0} duration={2} />
        <Nested id="b" of={Free} start={0} duration={2} />
      </Track>,
    );
    const m = await mountPlayer(state);
    await m.seek(0.5);
    for (const id of ["a/fx", "b/fx"])
      expect(m.container.querySelector(`[data-el="${id}"] [data-free]`)?.textContent).toBe("free code");
    await m.unmount();
  });
});

describe("bands with a nested scene", () => {
  it("starts a canvas above a nested scene whose overlays footage on a higher track must cover", () => {
    const state = file(Card, true);
    const resolveNested = makeNestedResolver(() => state);
    const bands = trackBands(state, resolveNested);
    expect(bands.count).toBe(2);
    expect(bands.slotOf.get("nest")).toBe(0);
    expect(bands.bandOf.get("cutout")).toBe(1);
    expect(buildFramePlan(state, 1.5, resolveNested).ops.find((o) => o.id === "speaker")?.band).toBe(1);
  });

  it("keeps one canvas for a nested scene with no overlays", () => {
    const state = resolved(
      <>
        <Track id="main">
          <Clip id="talk" src="asset:a" in={0} out={4} />
        </Track>
        <Track id="nest" layout="free">
          <Nested id="card" of={Plain} start={0} duration={3} />
        </Track>
        <Track id="cutout" layout="free">
          <Clip id="speaker" src="asset:a" start={0} in={0} out={4} />
        </Track>
      </>,
    );
    expect(
      trackBands(
        state,
        makeNestedResolver(() => state),
      ).count,
    ).toBe(1);
  });
});

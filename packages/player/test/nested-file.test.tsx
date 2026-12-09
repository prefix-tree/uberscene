import type { ReactNode } from "react";

import { Clip, Composition, Nested, Shape, Title, Track } from "@uberscene/kit";
import { collect, type ResolvedState, resolve } from "@uberscene/sdk/resolver";

import { makeNestedResolver } from "../src/nested";
import { mountPlayer } from "./helpers/react";
import { DEFAULT_MANIFEST } from "./helpers/state";
import { buildFramePlan } from "./internal";

// A `<Nested>` whose scene is a whole composition (another file's default export) is drawn at that composition's own
// size and rate, and fitted into the nested element's box as a clip of that size would be.

/** Another file's default export: 100 by 200 at 24 frames a second, a picture with a title over it. */
function Band({ label = "band" }: { label?: string }) {
  return (
    <Composition fps={24} width={100} height={200}>
      <Track id="band-bg">
        <Clip id="band-shot" src="asset:a" in={0} out={4} fit="cover" />
      </Track>
      <Track id="band-text" layout="free">
        <Title id="name" start={0} duration={4}>
          {label}
        </Title>
        <Shape id="dot" start={0} duration={4} type="rectangle" width={10} height={10} />
      </Track>
    </Composition>
  );
}

const resolved = (tracks: ReactNode): ResolvedState =>
  resolve(
    collect(
      <Composition fps={30} width={320} height={180}>
        <Track id="main">
          <Clip id="talk" src="asset:a" in={0} out={4} />
        </Track>
        <Track id="nest" layout="free">
          {tracks}
        </Track>
      </Composition>,
    ),
    DEFAULT_MANIFEST,
  );

const opOf = (state: ResolvedState, id: string, t = 0.5) =>
  buildFramePlan(
    state,
    t,
    makeNestedResolver(() => state),
  ).ops.find((o) => o.id === id)!;

describe("where a nested composition of another size is drawn", () => {
  it("fits the frame as a clip of its size does: all of it, centred", () => {
    const state = resolved(<Nested id="band" of={Band} start={0} duration={3} />);
    expect(state.errors).toEqual([]);
    const op = opOf(state, "band");
    expect(op.kind).toBe("nested");
    expect(op.nested?.state.composition).toMatchObject({ width: 100, height: 200, fps: 24 });
    // 100x200 in 320x180: as tall as the frame, half as wide as tall, in the middle.
    expect(op.rect).toEqual({ x: 115, y: 0, w: 90, h: 180 });
    expect(op.crop).toBeUndefined();
  });

  it("is contained in its box", () => {
    const state = resolved(
      <Nested id="band" of={Band} start={0} duration={3} box={{ x: 20, y: 10, width: 120, height: 160 }} />,
    );
    // The box is 120x160; the scene, 1:2, is 80x160 in the middle of it.
    expect(opOf(state, "band").rect).toEqual({ x: 40, y: 10, w: 80, h: 160 });
  });

  it("covers its box with `fit=cover`, cropped in the scene's own pixels", () => {
    const state = resolved(
      <Nested id="band" of={Band} start={0} duration={3} fit="cover" box={{ x: 20, y: 10, width: 120, height: 160 }} />,
    );
    const op = opOf(state, "band");
    expect(op.rect).toEqual({ x: 20, y: 10, w: 120, h: 160 });
    // 120x160 is 3:4: of the scene's 100x200, the middle 100 by 133.3.
    expect(op.crop?.x).toBeCloseTo(0);
    expect(op.crop?.w).toBeCloseTo(100);
    expect(op.crop?.h).toBeCloseTo(400 / 3);
    expect(op.crop?.y).toBeCloseTo((200 - 400 / 3) / 2);
  });

  it("shows a part of it with `transform.crop`, in fractions of the scene's frame", () => {
    // The middle half of its height: 100x100 of the scene, which fills a square box.
    const state = resolved(
      <Nested
        id="band"
        of={Band}
        start={0}
        duration={3}
        transform={{ crop: { y: 0.25, height: 0.5 } }}
        box={{ x: 20, y: 10, width: 120, height: 120 }}
      />,
    );
    const op = opOf(state, "band");
    expect(op.rect).toEqual({ x: 20, y: 10, w: 120, h: 120 });
    expect(op.crop).toEqual({ x: 0, y: 50, w: 100, h: 100 });
  });

  it("shows the scene's own second, whatever the two frame rates", () => {
    const state = resolved(<Nested id="band" of={Band} start={1} in={0.5} duration={2} />);
    // Outer frame 45 (1.5 s) is half a second in: the scene's second 1, its frame 24.
    expect(opOf(state, "band", 1.5).nested?.time).toBe(1);
    // Outer frame 31 is a thirtieth in: the scene's 0.5333 s, still its frame 12, drawn at that frame's start.
    expect(opOf(state, "band", 31 / 30).nested?.time).toBe(0.5);
    // Outer frame 32 is the scene's 0.5667 s: its frame 13.
    expect(opOf(state, "band", 32 / 30).nested?.time).toBe(13 / 24);
  });
});

describe("a scene of tracks", () => {
  it("is drawn at the outer time as it is, not held to frames: it is in this file's own frames", () => {
    function Plain() {
      return (
        <Track id="plain-bg">
          <Clip id="plain-shot" src="asset:a" in={0} out={4} />
        </Track>
      );
    }
    const state = resolved(<Nested id="plain" of={Plain} start={0} duration={2} />);
    expect(opOf(state, "plain", 0.51).nested?.time).toBe(0.51);
  });
});

describe("overlays inside a nested composition of another size", () => {
  it("are laid out at the scene's own size and scaled into the nested element's box", async () => {
    const state = resolved(
      <Nested id="band" of={Band} start={0} duration={3} box={{ x: 20, y: 10, width: 120, height: 160 }} />,
    );
    const m = await mountPlayer(state);
    await m.seek(0.5);
    const op = buildFramePlan(state, 0.5, m.ref.core.resolveNested).ops.find((o) => o.id === "band")!;
    const wrapper = m.container.querySelector('[data-nested="band"]') as HTMLElement;
    expect(wrapper.querySelector('[data-el="band/name"]')?.textContent).toBe("band");
    const placedBox = wrapper.firstElementChild as HTMLElement;
    expect(placedBox.style.width).toBe("80px");
    expect(placedBox.style.height).toBe("160px");
    expect(placedBox.style.transform).toBe("matrix(1, 0, 0, 1, 40, 10)");
    const sceneBox = placedBox.firstElementChild as HTMLElement;
    expect(sceneBox.style.width).toBe("100px");
    expect(sceneBox.style.height).toBe("200px");
    expect(sceneBox.style.transform).toBe(`scale(${op.rect.w / 100}, ${op.rect.h / 200})`);
    expect(sceneBox.style.transform).toBe("scale(0.8, 0.8)");
    await m.unmount();
  });

  it("are moved with a crop, so what the canvas shows of the footage is what shows of them", async () => {
    const state = resolved(
      <Nested
        id="band"
        of={Band}
        start={0}
        duration={3}
        transform={{ crop: { y: 0.25, height: 0.5 } }}
        box={{ x: 20, y: 10, width: 120, height: 120 }}
      />,
    );
    const m = await mountPlayer(state);
    await m.seek(0.5);
    const placedBox = m.container.querySelector('[data-nested="band"]')?.firstElementChild as HTMLElement;
    expect(placedBox.style.overflow).toBe("hidden");
    const sceneBox = placedBox.firstElementChild as HTMLElement;
    expect(sceneBox.style.transform).toBe("scale(1.2, 1.2) translate(0px, -50px)");
    await m.unmount();
  });
});

describe("the scene a nested element resolves to", () => {
  it("is one for each `props` a scene is called with", () => {
    const state = resolved(
      <>
        <Nested id="one" of={Band} props={{ label: "one" }} start={0} duration={1} />
        <Nested id="two" of={Band} props={{ label: "two" }} start={1} duration={1} />
        <Nested id="again" of={Band} props={{ label: "one" }} start={2} duration={1} />
        <Nested id="plain" of={Band} start={3} duration={0.5} />
        <Nested id="bare" of={Band} start={3.5} duration={0.5} />
      </>,
    );
    expect(state.errors).toEqual([]);
    const resolveNested = makeNestedResolver(() => state);
    const scene = (id: string) => resolveNested(state.items.get(id)!)!;
    expect(scene("one").items.get("name")?.text).toBe("one");
    expect(scene("two").items.get("name")?.text).toBe("two");
    expect(scene("two")).not.toBe(scene("one"));
    // Equal props are one scene, so one compositor's worth of work; and the same state on every ask.
    expect(scene("again")).toBe(scene("one"));
    expect(scene("one")).toBe(scene("one"));
    expect(scene("plain").items.get("name")?.text).toBe("band");
    expect(scene("bare")).toBe(scene("plain"));
    expect(scene("plain")).not.toBe(scene("one"));
  });

  it("tells two functions in `props` apart", () => {
    const [a, b] = [() => 1, () => 1];
    const state = resolved(
      <>
        <Nested id="one" of={Band} props={{ pick: a }} start={0} duration={1} />
        <Nested id="two" of={Band} props={{ pick: b }} start={1} duration={1} />
        <Nested id="again" of={Band} props={{ pick: a }} start={2} duration={1} />
      </>,
    );
    const resolveNested = makeNestedResolver(() => state);
    const scene = (id: string) => resolveNested(state.items.get(id)!)!;
    expect(scene("two")).not.toBe(scene("one"));
    expect(scene("again")).toBe(scene("one"));
  });
});

import { describe, expect, it } from "vitest";

import { blendFor, keyPathsOf, type MaskProps, SCHEMAS_BY_KIND } from "@uberscene/kit/schema";
import { buildSourceIndex, collectModule, Executor, lint, loadModule, resolve } from "@uberscene/sdk";

import { manifest } from "./helpers";

// Several masks on one element, joined by their `mode` in file order, and a mask's values that take keys: its drawn
// outline's points, its feather and its opacity (#235).

const file = (inside: string) => `import { Clip, Composition, Mask, Track } from "@uberscene/kit";

export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="t" layout="free">
        <Clip id="c" src="asset:city" start={0} duration={4}>
          ${inside}
        </Clip>
      </Track>
    </Composition>
  );
}
`;

const maskSchema = SCHEMAS_BY_KIND.mask as unknown as {
  parse(value: unknown): MaskProps;
  safeParse(value: unknown): { success: boolean };
};
/** A placement's props, read as plain values. */
const propsOf = (p: { readonly props: object } | undefined) => (p?.props ?? {}) as Record<string, unknown>;
const tree = (text: string) => collectModule(loadModule(text) as never, {}, { index: buildSourceIndex(text) });
const corners = (x: number) => [
  { x, y: 0 },
  { x: x + 100, y: 0 },
  { x: x + 100, y: 100 },
  { x, y: 100 },
];
const square = (x: number) => JSON.stringify(corners(x));
const MASKS = `<Mask id="m1" shape={{ ellipse: { cx: 0.5, cy: 0.5, rx: 0.4, ry: 0.4 } }} />
          <Mask id="m2" mode="subtract" shape={{ rect: { x: 0.45, y: 0, width: 0.1, height: 1 } }} feather={8} />
          <Mask id="m3" type="drawn" mode="intersect"
            path={{ points: [{ at: 0, value: ${square(0)} }, { at: 2, value: ${square(200)}, easing: "easeIn" }] }}
            opacity={[{ at: 0, value: 0 }, { at: 0.5, value: 1 }]}
            feather={{ type: "wiggle", amount: 2, base: 4 }} />`;

describe("a mask's schema", () => {
  it("takes a mode, add when none is written, and refuses one it does not know", () => {
    expect(maskSchema.parse({ id: "m" }).mode).toBe("add");
    for (const mode of ["add", "subtract", "intersect"]) expect(maskSchema.parse({ id: "m", mode }).mode).toBe(mode);
    expect(maskSchema.safeParse({ id: "m", mode: "difference" }).success).toBe(false);
  });

  it("takes keys on its outline's points, its feather and its opacity, and keeps a shape constant", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ];
    const keyed = {
      id: "m",
      type: "drawn",
      path: { points: [{ at: 0, value: points }], closed: true },
      feather: [{ at: 0, value: 2 }],
      opacity: [{ at: 1, value: 0.5 }],
    };
    expect(maskSchema.safeParse(keyed).success).toBe(true);
    const shape = { id: "m", shape: { rect: [{ at: 0, value: { x: 0, y: 0, width: 1, height: 1 } }] } };
    expect(maskSchema.safeParse(shape).success).toBe(false);
    // A link is read from an element's own items, which a mask is one of: its values take none.
    expect(maskSchema.safeParse({ id: "m", opacity: { link: "h.transform.opacity" } }).success).toBe(false);
    expect(keyPathsOf("mask").map((k) => k.property)).toEqual(["mask.path.points", "mask.feather", "mask.opacity"]);
    expect(blendFor("mask.path.points")).toBe("points");
  });
});

describe("a mask's keys", () => {
  it("are items under the mask, and its props keep the first key's value", () => {
    const state = resolve(tree(file(MASKS)), manifest);
    expect(state.errors).toEqual([]);
    const m3 = state.items.get("m3")!;
    expect(propsOf(m3).path).toEqual({ points: corners(0), closed: true });
    expect(propsOf(m3).opacity).toBe(0);
    expect(propsOf(m3).feather).toBe(4);
    const kids = m3.children
      .map((id) => state.items.get(id)!)
      .map((c) => [c.id, c.kind, propsOf(c).property, propsOf(c).at ?? null]);
    expect(kids).toEqual([
      ["m3.path.points.0", "keyframe", "mask.path.points", 0],
      ["m3.path.points.1", "keyframe", "mask.path.points", 2],
      ["m3.feather.generator", "generator", "mask.feather", null],
      ["m3.opacity.0", "keyframe", "mask.opacity", 0],
      ["m3.opacity.1", "keyframe", "mask.opacity", 0.5],
    ]);
    // The second key sits at its time inside the clip.
    expect(state.items.get("m3.path.points.1")?.range.start.toSeconds()).toBe(2);
    // Every mask is kept, in file order, with its mode.
    const masks = state.items
      .get("c")!
      .children.filter((id) => id.startsWith("m"))
      .map((id) => state.items.get(id)!);
    expect(masks.map((m) => [m.id, propsOf(m).mode])).toEqual([
      ["m1", "add"],
      ["m2", "subtract"],
      ["m3", "intersect"],
    ]);
  });

  it("are added and moved by the key actions, at the mask's path", () => {
    const exec = new Executor({ tree: tree(file(MASKS)), manifest });
    const added = exec.execute({
      type: "key/add",
      params: { id: "m1", path: "opacity", at: 1, value: 0.5 },
    });
    expect(added.ok).toBe(true);
    expect(exec.state().items.get("m1.opacity.0")?.props).toMatchObject({ property: "mask.opacity", value: 0.5 });
    const moved = exec.execute({ type: "key/move", params: { id: "m3", path: "path.points", at: 2, to: 3 } });
    expect(moved.ok).toBe(true);
    expect(propsOf(exec.state().items.get("m3.path.points.1")).at).toBe(3);
    const refused = exec.can({ type: "key/add", params: { id: "m1", path: "shape", at: 0, value: 1 } });
    expect(refused.ok).toBe(false);
  });

  it("are refused when a value is not one the mask takes", () => {
    const exec = new Executor({ tree: tree(file(MASKS)), manifest });
    const r = exec.can({ type: "key/add", params: { id: "m1", path: "opacity", at: 1, value: 3 } });
    expect(r).toMatchObject({ ok: false, errors: [{ code: "INVALID_PARAMS" }] });
  });
});

describe("mask/update", () => {
  it("sets a mask's mode", () => {
    const exec = new Executor({ tree: tree(file(MASKS)), manifest });
    expect(exec.execute({ type: "mask/update", params: { id: "m1", props: { mode: "intersect" } } }).ok).toBe(true);
    expect(propsOf(exec.state().items.get("m1")).mode).toBe("intersect");
  });
});

describe("lint on masks", () => {
  it("reports nothing for several masks on a clip", () => {
    const found = lint(file(MASKS), { manifest }).filter((d) => d.rule === "not-rendered");
    expect(found).toEqual([]);
  });

  it("warns when two keys of a drawn mask's points have different counts", () => {
    const three = "[{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }]";
    const found = lint(
      file(
        `<Mask id="m" type="drawn" path={{ points: [{ at: 0, value: ${three} }, { at: 1, value: ${square(0)} }] }} />`,
      ),
      { manifest },
    ).filter((d) => d.rule === "morph-point-count");
    expect(found.map((d) => `${d.id}:${d.prop}`)).toEqual(["m:path.points"]);
    expect(found[0]!.message).toContain("the keys at 0s and 1s have 3 and 4 points");
  });
});

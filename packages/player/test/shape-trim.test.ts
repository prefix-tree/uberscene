import { buildSourceIndex, collectModule, loadModule, placed, type ResolvedState, resolve } from "@uberscene/sdk";

import { shapeDrawing } from "../src/elements/shape/drawing";
import { childrenOf, fixtureManifest } from "./helpers/state";

// A trimmed outline: one dash as long as the part from `start` to `end`, and a gap longer than the outline, so no
// second dash starts at an open path's end and leaves a cap's dot there. A part moved past the end by `offset` repeats
// once per outline instead, so its rest carries on from the first point. A 100 by 50 rectangle's outline is 300 pixels.

const file = (props: string) => `import { Composition, Shape, Track } from "@uberscene/kit";

export default function Video() {
  return (
    <Composition fps={30} width={1000} height={600}>
      <Track id="cards" layout="free">
        <Shape id="s" start={0} duration={4} type="rectangle" width={100} height={50} fill={{ type: "none" }} ${props} />
      </Track>
    </Composition>
  );
}
`;

const load = (text: string): ResolvedState =>
  resolve(collectModule(loadModule(text) as never, {}, { index: buildSourceIndex(text) }), fixtureManifest);

function markup(state: ResolvedState, time: number): string {
  const placement = placed(state.items.get("s"), "shape")!;
  return shapeDrawing({ placement, children: childrenOf(state, "s"), state, time }).prepared.markup;
}

const stroke = (trim: string) => `stroke={{ color: "#ffffff", thickness: 4, lineCap: "round", trim: ${trim} }}`;

describe("a shape whose outline is trimmed", () => {
  const drawOn = load(file(stroke(`{ end: [{ at: 0, value: 0 }, { at: 2, value: 1 }] }`)));

  it("resolves with no errors", () => {
    expect(drawOn.errors).toEqual([]);
  });

  it("draws no outline at all while the part is empty, so a round cap leaves no dot", () => {
    expect(markup(drawOn, 0)).toContain('stroke="none"');
  });

  it("draws the keyed part of the outline half way", () => {
    const m = markup(drawOn, 1);
    expect(m).toContain('stroke-dasharray="150 300"');
    expect(m).toContain('stroke-dashoffset="0"');
  });

  it("draws the whole outline with no dash once the part is all of it", () => {
    const m = markup(drawOn, 3);
    expect(m).toContain('stroke="#ffffff"');
    expect(m).not.toContain("stroke-dasharray");
  });

  it("moves the part round by offset, in whole turns", () => {
    const m = markup(load(file(stroke(`{ start: 0.25, end: 0.5, offset: 0.9 }`))), 0);
    expect(m).toContain('stroke-dasharray="75 300"');
    // 0.25 + 0.9 is 1.15 turns: 0.15 of the outline, 45 pixels in.
    expect(m).toContain('stroke-dashoffset="-45"');
  });

  it("carries a part moved past the end on from the first point", () => {
    // From 0.8 of the way round for 0.3: 0.2 before the end, then 0.1 from the first point.
    const m = markup(load(file(stroke(`{ start: 0.6, end: 0.9, offset: 0.2 }`))), 0);
    expect(m).toContain('stroke-dasharray="90 210"');
    expect(m).toContain('stroke-dashoffset="-240"');
  });

  it("reads start and end either way round", () => {
    const m = markup(load(file(stroke(`{ start: 0.75, end: 0.25 }`))), 0);
    expect(m).toContain('stroke-dasharray="150 300"');
    expect(m).toContain('stroke-dashoffset="-75"');
  });

  it("measures a curved path's outline, as the export draws it", () => {
    const state = load(
      file(`type="path" points={[{ x: 0, y: 0 }, { x: 1, y: 0 }]} ${stroke(`{ start: 0, end: 0.5 }`)}`).replace(
        'type="rectangle" ',
        "",
      ),
    );
    expect(state.errors).toEqual([]);
    expect(markup(state, 0)).toContain('stroke-dasharray="50 100"');
  });
});

describe("what a trim refuses", () => {
  const errors = (props: string) => load(file(props)).errors.map((e) => e.message);

  it("a dashed outline as well", () => {
    expect(
      errors(`stroke={{ color: "#fff", thickness: 2, dashArray: [10], trim: { end: 0.5 } }}`).join("\n"),
    ).toContain("trimmed or dashed, not both");
  });

  it("the draw entrance as well", () => {
    expect(errors(`enter={{ type: "draw" }} ${stroke(`{ end: 0.5 }`)}`).join("\n")).toContain('enter "draw"');
  });

  it("a start or end outside the outline", () => {
    expect(errors(stroke(`{ end: 1.5 }`))).not.toEqual([]);
  });
});

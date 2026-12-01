import { overlayPlacement } from "../src/engine";
import { mountPlayer } from "./helpers/react";
import { type ItemSpec, makeState, type StateSpec } from "./helpers/state";

const title = (props: Record<string, unknown> = {}): ItemSpec => ({
  id: "name",
  kind: "title",
  start: 0,
  duration: 4,
  props: {
    text: "Hello there",
    box: { x: 200, y: 120, origin: "center" },
    transform: { rotation: 20, scale: 1.5, anchor: { x: 0.25, y: 0.5 } },
    ...props,
  },
});
const arm: ItemSpec = {
  id: "arm",
  kind: "shape",
  start: 0,
  duration: 4,
  props: {
    type: "rectangle",
    fill: "#2244ff",
    width: 40,
    height: 200,
    box: { x: 300, y: 100, width: 40, height: 200 },
    transform: { rotation: 90, scale: 0.5, anchor: { x: 0.5, y: 0 } },
  },
};

const stateOf = (items: ItemSpec[], camera?: StateSpec["camera"]) =>
  makeState({ tracks: [{ id: "titles", layout: "free", items }], ...(camera ? { camera } : {}) });

/** The matrix the DOM layer draws the element with: its CSS transform, with the fraction of its move put back. */
function drawn(root: Element, id: string): number[] {
  const el = root.querySelector(`[data-el="${id}"]`) as HTMLElement;
  const [a, b, c, d, e, f] = el.style.transform
    .replace(/^matrix\(|\)$/g, "")
    .split(",")
    .map(Number) as number[];
  return [a!, b!, c!, d!, e! + (Number.parseFloat(el.style.left) || 0), f! + (Number.parseFloat(el.style.top) || 0)];
}

async function expectDrawnAsPlaced(state: ReturnType<typeof stateOf>, id: string, t: number) {
  const m = await mountPlayer(state);
  await m.seek(t);
  const placed = overlayPlacement(state, id, t)!;
  const el = m.container.querySelector(`[data-el="${id}"]`) as HTMLElement;
  expect(Number.parseFloat(el.style.width)).toBeCloseTo(placed.rect.w, 5);
  expect(Number.parseFloat(el.style.height)).toBeCloseTo(placed.rect.h, 5);
  const { a, b, c, d, e, f } = placed.matrix;
  const got = drawn(m.container, id);
  [a, b, c, d, e, f].forEach((v, i) => expect(got[i]).toBeCloseTo(v, 5));
  await m.unmount();
  return placed;
}

describe("overlayPlacement", () => {
  it("is where the DOM layer draws a title", async () => {
    const placed = await expectDrawnAsPlaced(stateOf([title()]), "name", 1);
    expect(placed.view).toEqual({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
    expect(placed.frame).toMatchObject({ width: 640, height: 360 });
  });

  it("is where it is drawn under a camera, with the camera's turn and zoom as its view", async () => {
    const state = stateOf([title()], { tracks: ["titles"], props: { x: 40, y: -20, zoom: 2, rotation: 30 } });
    const placed = await expectDrawnAsPlaced(state, "name", 1);
    const r = (30 * Math.PI) / 180;
    // The view turns the other way and zooms twice: a box moved right by one pixel moves two, turned 30° anticlockwise.
    expect(placed.view.a).toBeCloseTo(2 * Math.cos(r), 9);
    expect(placed.view.b).toBeCloseTo(-2 * Math.sin(r), 9);
    expect(placed.view.e).toBe(0);
  });

  it("is where it is drawn following another element, read in that element's box", async () => {
    const state = stateOf([arm, title({ follow: "arm", box: { x: 20, y: 200, origin: "center" } })]);
    const placed = await expectDrawnAsPlaced(state, "name", 1);
    expect(placed.frame).toEqual({ width: 40, height: 200 });
    // The arm is turned a quarter and halved: one pixel of its box right is half a pixel down on screen.
    expect(placed.view.a).toBeCloseTo(0, 9);
    expect(placed.view.b).toBeCloseTo(0.5, 9);
  });

  it("is undefined for an element the state does not hold", () => {
    expect(overlayPlacement(stateOf([title()]), "nobody", 1)).toBeUndefined();
  });
});

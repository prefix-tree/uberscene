// Where an element stands among its siblings after an edit and its undo: in the editor, and in the file it saves to.
import { describe, expect, it } from "vitest";

import {
  type ActionInput,
  buildSourceIndex,
  collectModule,
  Executor,
  foldToSource,
  loadModule,
  type ResolvedState,
  resolve,
} from "@uberscene/sdk";

import { manifest, serialize } from "./helpers";

const file = (body: string) => `import { Clip, Composition, Title, Track } from "@uberscene/kit";

export default function Video() {
  return (
    <Composition fps={30} width={1920} height={1080}>
${body}
    </Composition>
  );
}
`;

const load = (text: string): ResolvedState =>
  resolve(collectModule(loadModule(text) as never, {}, { index: buildSourceIndex(text) }), manifest);
const executor = (text: string): Executor =>
  new Executor({
    tree: collectModule(loadModule(text) as never, {}, { index: buildSourceIndex(text) }),
    manifest,
    now: () => 0,
  });
const run = (exec: Executor, action: ActionInput) => {
  const result = exec.execute(action);
  expect(result.ok ? [] : result.errors).toEqual([]);
};
const order = (state: ResolvedState, parent: string) => state.tree.byId.get(parent)?.children.map((c) => c.id);
/** The file after the executor's edits, with nothing skipped, reloading to what the executor holds. */
const saved = (text: string, exec: Executor): ResolvedState => {
  const result = foldToSource(text, exec.log(), exec.state());
  expect(result.skipped).toEqual([]);
  const again = load(result.text);
  expect(again.errors).toEqual([]);
  expect(serialize(again, false)).toEqual(serialize(exec.state(), false));
  return again;
};

describe("undoing a ripple delete", () => {
  const FREE = file(`      <Track id="t" layout="free">
        <Title id="a" start={0} duration={2}>A</Title>
        <Title id="b" start={2} duration={2}>B</Title>
        <Title id="c" start={4} duration={2}>C</Title>
      </Track>`);

  it("puts the element back between its siblings, not first on its track", () => {
    const exec = executor(FREE);
    run(exec, { type: "clip/rippleDelete", params: { id: "b" } });
    expect(order(exec.state(), "t")).toEqual(["a", "c"]);
    exec.undo();
    expect(order(exec.state(), "t")).toEqual(["a", "b", "c"]);
    expect(exec.state().items.get("c")?.range.start.toSeconds()).toBe(4);
    expect(order(saved(FREE, exec), "t")).toEqual(["a", "b", "c"]);
  });
});

describe("an element put after a sibling that is then removed", () => {
  const SEQUENCE = file(`      <Track id="main">
        <Clip id="a" src="asset:city" in={0} out={2} />
        <Clip id="b" src="asset:city" in={2} out={4} />
        <Clip id="c" src="asset:city" in={4} out={6} />
      </Track>`);

  it("stays where it was put, in the editor as in the file", () => {
    const exec = executor(SEQUENCE);
    run(exec, {
      type: "clip/add",
      params: { id: "x", trackId: "main", src: "asset:city", place: { after: "b" }, in: 0, out: 1 },
    });
    run(exec, { type: "element/remove", params: { id: "b" } });
    expect(order(exec.state(), "main")).toEqual(["a", "x", "c"]);
    expect(order(saved(SEQUENCE, exec), "main")).toEqual(["a", "x", "c"]);
  });

  it("stays put when the siblings before it go too", () => {
    const exec = executor(SEQUENCE);
    run(exec, {
      type: "clip/add",
      params: { id: "x", trackId: "main", src: "asset:city", place: { after: "b" }, in: 0, out: 1 },
    });
    run(exec, { type: "element/remove", params: { id: "b" } });
    run(exec, { type: "element/remove", params: { id: "a" } });
    expect(order(exec.state(), "main")).toEqual(["x", "c"]);
    expect(order(saved(SEQUENCE, exec), "main")).toEqual(["x", "c"]);
  });
});

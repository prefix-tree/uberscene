import { describe, expect, it } from "vitest";
import { z } from "zod";

import { effect, transition } from "@uberscene/kit";
import { collectModule, Executor, foldToSource, lint, loadModule, resolve } from "@uberscene/sdk";

import { propsOf } from "./helpers";

const INVERT = "vec4 effect(vec2 uv) { vec4 c = texture(image, uv); return vec4(1.0 - c.rgb, c.a); }";

const file = (body: string, declarations = "") => `import { z } from "zod";
import { Clip, Composition, effect, transition, Track, Transition } from "@uberscene/kit";
${declarations}
export default function V() {
  return <Composition fps={30} width={640} height={360}><Track id="t">${body}</Track></Composition>;
}`;
const manifest = { assets: { city: { id: "city", kind: "video" as const, duration: 10 } } };
const stateOf = (source: string) => resolve(collectModule(loadModule(source) as never), manifest);

describe("effect() and transition()", () => {
  it("return the definition as a value, and refuse a name or shader no renderer could use", () => {
    expect(effect({ name: "my-invert", shader: INVERT }).name).toBe("my-invert");
    expect(effect({ name: "my-invert", shader: INVERT }).definition.passes).toEqual([INVERT]);
    expect(transition({ name: "my-cut", shader: "vec4 transition(vec2 uv) { return texture(to, uv); }" }).name).toBe(
      "my-cut",
    );
    expect(() => effect({ name: "blur", shader: INVERT })).toThrow("is built in");
    expect(() => effect({ name: "Bad Name", shader: INVERT })).toThrow("lowercase letters");
    expect(() => effect({ name: "x", shader: "void main() {}" })).toThrow("defines vec4 effect(vec2 uv)");
    expect(() =>
      effect({
        name: "x",
        params: z.object({ amount: z.number() }),
        shader: "vec4 effect(vec2 uv) { return vec4(params.amont); }",
      }),
    ).toThrow("reads params.amont, which its params do not declare");
    expect(() => effect({ name: "x", params: z.object({ a__b: z.number() }), shader: INVERT })).toThrow(
      'param "a__b" is not a name',
    );
  });

  it("take an effect of several passes, each checked, and refuse passes on a transition or with a shader", () => {
    expect(effect({ name: "two-pass", passes: [INVERT, INVERT] }).name).toBe("two-pass");
    expect(() => effect({ name: "x", passes: [] })).toThrow("passes is empty");
    expect(() => effect({ name: "x", passes: [INVERT, "void main() {}"] })).toThrow(
      "pass 2 defines vec4 effect(vec2 uv)",
    );
    expect(() => effect({ name: "x", shader: INVERT, passes: [INVERT] })).toThrow("a shader or passes, not both");
    expect(() => effect({ name: "x" })).toThrow("a shader or passes, not both");
    expect(() =>
      transition({ name: "x", passes: ["vec4 transition(vec2 uv) { return texture(to, uv); }", "x"] }),
    ).toThrow("a transition is one shader");
    // Params are read as params.NAME, so any name is free: a GLSL function's or an input's.
    const free = z.object({ length: z.number(), image: z.number(), mix: z.number() });
    const reads = "vec4 effect(vec2 uv) { return texture(image, uv) * params.length * params.image * params.mix; }";
    expect(effect({ name: "free-names", params: free, shader: reads }).name).toBe("free-names");
  });

  it("check a built-in shader effect's params and fill its defaults", () => {
    const ok = stateOf(file(`<Clip id="c" src="asset:city" effects={[{ type: "levels", gamma: 1.5 }]} />`));
    expect(ok.errors).toEqual([]);
    expect(propsOf(ok.items.get("c.effects.0"))?.params).toEqual({ black: 0, white: 1, gamma: 1.5 });
    const bad = stateOf(file(`<Clip id="c" src="asset:city" effects={[{ type: "levels", white: 2 }]} />`));
    expect(bad.errors.map((e) => e.prop)).toEqual(["effects.0.white"]);
  });

  it("put a file's effects on its state, with params checked and filled by their schema", () => {
    const state = stateOf(
      file(
        `<Clip id="c" src="asset:city" effects={[{ type: jitter, amount: 0.5 }, { type: jitter }]} />`,
        `const jitter = effect({ name: "jitter", params: z.object({ amount: z.number().min(0).max(1).default(0.3) }), shader: \`${INVERT}\` });`,
      ),
    );
    expect(state.errors).toEqual([]);
    expect(state.shaders.map((s) => `${s.kind}:${s.name}`)).toEqual(["effect:jitter"]);
    expect(propsOf(state.items.get("c.effects.0"))?.params).toEqual({ amount: 0.5 });
    expect(propsOf(state.items.get("c.effects.1"))?.params).toEqual({ amount: 0.3 });

    const bad = stateOf(
      file(
        `<Clip id="c" src="asset:city" effects={[{ type: "jitter", amount: 4 }]} />`,
        `export const jitter = effect({ name: "jitter", params: z.object({ amount: z.number().max(1) }), shader: \`${INVERT}\` });`,
      ),
    );
    expect(bad.errors.map((e) => `${e.id}.${e.prop}`)).toEqual(["c.effects.0.amount"]);
  });

  it("let a transition of the file's own sit between two clips, and keep each file's shaders apart", () => {
    const state = stateOf(
      file(
        `<Clip id="a" src="asset:city" in={0} out={2} /><Transition id="x" type={sweep} duration={0.5} /><Clip id="b" src="asset:city" in={0} out={2} />`,
        `const sweep = transition({ name: "sweep", shader: "vec4 transition(vec2 uv) { return uv.x < progress ? texture(to, uv) : texture(from, uv); }" });`,
      ),
    );
    expect(state.errors).toEqual([]);
    expect(state.items.get("x")?.between).toEqual(["a", "b"]);
    expect(stateOf(file(`<Clip id="a" src="asset:city" />`)).shaders).toEqual([]);
  });

  it("are accepted by the editor's actions", () => {
    const source = file(
      `<Clip id="a" src="asset:city" in={0} out={2} /><Transition id="x" type="crossfade" duration={0.5} /><Clip id="b" src="asset:city" in={0} out={2} />`,
      `export const inv = effect({ name: "inv", shader: \`${INVERT}\` });
export const sweep = transition({ name: "sweep", shader: "vec4 transition(vec2 uv) { return texture(to, uv); }" });`,
    );
    const exec = new Executor({ tree: collectModule(loadModule(source) as never), manifest });
    expect(exec.execute({ type: "effect/add", params: { id: "a", effect: { type: "inv" } } }).ok).toBe(true);
    expect(exec.execute({ type: "transition/update", params: { transitionId: "x", type: "sweep" } }).ok).toBe(true);
    expect(propsOf(exec.state().items.get("x"))?.type).toBe("sweep");
    expect(exec.execute({ type: "effect/add", params: { id: "a", effect: { type: "nope" } } }).ok).toBe(false);
  });

  it("want declarations at the top of the file, with a literal name and shader", () => {
    const d = lint(
      file(
        `<Clip id="a" src="asset:city" />`,
        `export const ok = effect({ name: "ok", params: z.object({}), shader: \`${INVERT}\` });
export const multi = effect({ name: "multi", passes: [\`${INVERT}\`, \`${INVERT}\`] });
const name = "late";
export const computed = effect({ name, shader: \`${INVERT}\` });
function make() { return transition({ name: "inner", shader: "" }); }`,
      ),
    ).filter((x) => x.rule === "declaration");
    expect(d.map((x) => x.message)).toEqual([
      expect.stringContaining("effect() takes a literal name and shader (or passes)"),
      expect.stringContaining("transition() inside a function or expression"),
    ]);
  });
});

describe("declarations as values", () => {
  it("are a file's own: nothing one file declares reaches another, however it is loaded", () => {
    const first = stateOf(
      file(`<Clip id="a" src="asset:city" />`, `export const one = effect({ name: "one", shader: \`${INVERT}\` });`),
    );
    const second = stateOf(
      file(`<Clip id="a" src="asset:city" />`, `export const two = effect({ name: "two", shader: \`${INVERT}\` });`),
    );
    expect(first.shaders.map((s) => s.name)).toEqual(["one"]);
    expect(second.shaders.map((s) => s.name)).toEqual(["two"]);
    expect(stateOf(file(`<Clip id="a" src="asset:city" />`)).shaders).toEqual([]);
    // A module imported another way (a bundled preview) is read the same way.
    const imported = {
      ...loadModule(
        file(
          `<Clip id="a" src="asset:city" />`,
          `export const three = effect({ name: "three", shader: \`${INVERT}\` });`,
        ),
      ),
    };
    expect(resolve(collectModule(imported as never), manifest).shaders.map((s) => s.name)).toEqual(["three"]);
  });

  it("are found on the element that uses them, or among the exports; one neither used nor exported is not", () => {
    const state = stateOf(
      file(
        `<Clip id="a" src="asset:city" effects={[{ type: used }]} />`,
        `const used = effect({ name: "used", shader: \`${INVERT}\` });
export const offered = effect({ name: "offered", shader: \`${INVERT}\` });
const hidden = effect({ name: "hidden", shader: \`${INVERT}\` });`,
      ),
    );
    expect(state.errors).toEqual([]);
    expect(state.shaders.map((s) => s.name).sort()).toEqual(["offered", "used"]);
    expect(propsOf(state.items.get("a.effects.0"))?.type).toBe("used");
  });

  it("refuse two different definitions under one name", () => {
    const state = stateOf(
      file(
        `<Clip id="a" src="asset:city" effects={[{ type: a }, { type: b }]} />`,
        `const a = effect({ name: "same", shader: \`${INVERT}\` });
const b = effect({ name: "same", shader: "vec4 effect(vec2 uv) { return vec4(1.0); }" });`,
      ),
    );
    expect(state.errors.map((e) => e.message)).toEqual([
      expect.stringContaining('two different effects are named "same"'),
    ]);
  });

  it("want one neither exported nor used to be exported, so the editor can offer it", () => {
    const d = lint(
      file(
        `<Clip id="a" src="asset:city" effects={[{ type: used }]} />`,
        `const used = effect({ name: "used", shader: \`${INVERT}\` });
export const offered = effect({ name: "offered", shader: \`${INVERT}\` });
const hidden = effect({ name: "hidden", shader: \`${INVERT}\` });`,
      ),
    ).filter((x) => x.rule === "declaration");
    expect(d.map((x) => x.message)).toEqual([
      "hidden is neither exported nor used: export it so the editor can offer it",
    ]);
  });

  it("are written back by the editor as the identifier that declares them", () => {
    const source = file(
      `<Clip id="a" src="asset:city" in={0} out={2} /><Transition id="x" type="crossfade" duration={0.5} /><Clip id="b" src="asset:city" in={0} out={2} />`,
      `export const inv = effect({ name: "inv", shader: \`${INVERT}\` });
export const sweep = transition({ name: "sweep", shader: "vec4 transition(vec2 uv) { return texture(to, uv); }" });`,
    );
    const exec = new Executor({ tree: collectModule(loadModule(source) as never), manifest });
    expect(exec.execute({ type: "effect/add", params: { id: "a", effect: { type: "inv" } } }).ok).toBe(true);
    expect(exec.execute({ type: "transition/update", params: { transitionId: "x", type: "sweep" } }).ok).toBe(true);
    const folded = foldToSource(source, exec.log(), exec.state());
    expect(folded.text).toContain("effects={[{ type: inv }]}");
    expect(folded.text).toContain('<Transition id="x" type={sweep}');
    const again = stateOf(folded.text);
    expect(again.errors).toEqual([]);
    expect(propsOf(again.items.get("a.effects.0"))?.type).toBe("inv");
    expect(propsOf(again.items.get("x"))?.type).toBe("sweep");
  });
});

describe("timeline children inside overlays", () => {
  it("keep a title's text, and collect a Layer's effects apart from its free code", () => {
    const state = stateOf(`import { z } from "zod";
import { Composition, effect, Layer, Title, Track } from "@uberscene/kit";
const swap = effect({ name: "swap", shader: "vec4 effect(vec2 uv) { return texture(image, uv); }" });
function Box() { return null; }
export default function V() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="t" layout="free">
        <Title id="h" start={0} duration={2} effects={[{ type: swap }]}>
          Hello
        </Title>
        <Layer id="l" start={0} duration={2} transform={{ opacity: [{ at: 0, value: 1 }] }} effects={[{ type: swap }]}>
          <Box />
        </Layer>
      </Track>
    </Composition>
  );
}`);
    expect(state.errors).toEqual([]);
    expect(state.tree.byId.get("h")?.text).toBe("Hello");
    expect(state.items.get("l")?.children).toEqual(["l.transform.opacity.0", "l.effects.0"]);
    expect(state.tree.byId.get("l")?.interior?.component).toBe("Box");
  });
});

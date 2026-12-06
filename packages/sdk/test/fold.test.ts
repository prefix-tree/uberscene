import ts from "typescript";
import { describe, expect, it } from "vitest";

import {
  type ActionInput,
  applyEdits,
  buildSourceIndex,
  collectModule,
  Executor,
  foldToSource,
  lint,
  loadModule,
  printElement,
  printProp,
  resolve,
} from "@uberscene/sdk";

import { fixtureExecutor, fixturesDir, fixtureText, manifest, serialize } from "./helpers";

function changedLines(a: string, b: string): number {
  const x = a.split("\n"),
    y = b.split("\n");
  let n = 0;
  for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i]) n++;
  return n;
}

/**
 * A timeline without each element's `editable`. Undoing a delete of c3 writes back the anchor of b2, which a helper
 * generates on c3, so a save bakes b2 into a literal Title: the same element at the same place, now written out.
 */
const timeline = (items: ReturnType<typeof serialize>) => items.map(({ editable: _, ...item }) => item);

describe("fold", () => {
  it.each(["@uberscene/kit", "@cut/kit"])("imports newly materialized captions from %s", (moduleName) => {
    const initial = fixtureExecutor();
    initial.execute({ type: "caption/setAll", params: { captionsId: "cap", nodes: [] } });
    const generated = foldToSource(fixtureText, initial.log(), initial.state())
      .text.replace(/\bCaption,\s*/, "")
      .replaceAll("@uberscene/kit", moduleName);
    const exec = new Executor({ tree: initial.state().tree, manifest });
    expect(exec.execute({ type: "caption/update", params: { captionId: "cap-1", text: "Edited caption" } }).ok).toBe(
      true,
    );
    const result = foldToSource(generated, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    // Added to the file's own kit import, which stays the only one.
    const kitImports = [...result.text.matchAll(/import \{([^}]*)\} from "([^"]+)"/g)].filter(
      (m) => m[2] === moduleName,
    );
    expect(kitImports).toHaveLength(1);
    expect(kitImports[0]?.[1]).toMatch(/\bCaption\b/);
    expect(result.text).toContain("<Caption");
    expect(lint(result.text, { manifest }).filter((d) => d.severity === "error")).toEqual([]);
  });

  it("folds a trim into a one-token prop edit", () => {
    const exec = fixtureExecutor();
    exec.execute({ type: "clip/trim", params: { id: "c3", edge: "out", value: 25 } });
    const result = foldToSource(fixtureText, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    expect(result.baked).toEqual([]);
    expect(result.edits).toHaveLength(1);
    const edit = result.edits[0]!;
    expect(edit).toMatchObject({ kind: "prop", id: "c3", prop: "out", text: "{25}" });
    expect(fixtureText.slice(edit.range[0], edit.range[1])).toBe('"shot:2.end"');
    expect(changedLines(fixtureText, result.text)).toBe(1);
  });

  it("writes a reference that replaces a number as a plain string attribute", () => {
    const exec = fixtureExecutor();
    exec.execute({ type: "clip/trim", params: { id: "c3", edge: "out", value: 25 } });
    const seconds = foldToSource(fixtureText, exec.log(), exec.state()).text;
    expect(seconds).toContain("out={25}");
    const back = new Executor({ tree: exec.state().tree, manifest });
    expect(back.execute({ type: "clip/trim", params: { id: "c3", edge: "out", value: "shot:2.end" } }).ok).toBe(true);
    const result = foldToSource(seconds, back.log(), back.state());
    expect(result.text).toContain('out="shot:2.end"');
    expect(result.text).toBe(fixtureText);
  });

  it("moves a track and keeps the edits made inside it", async () => {
    // The moved block is printed anew; an edit inside it must land in that text, not overlap the removed original.
    const exec = fixtureExecutor();
    expect(exec.execute({ type: "track/reorder", params: { trackId: "music", position: 0 } }).ok).toBe(true);
    expect(exec.execute({ type: "audio/setFade", params: { id: "a1", out: 0.5 } }).ok).toBe(true);
    expect(exec.execute({ type: "audio/setVolume", params: { id: "a1", volume: 0.4 } }).ok).toBe(true);
    const result = foldToSource(fixtureText, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    expect(result.text.indexOf('<Track id="music"')).toBeLessThan(result.text.indexOf('<Track id="main"'));
    expect(result.text.match(/<Audio id="a1"/g)).toHaveLength(1);
    expect(result.text).toMatch(/<Audio id="a1"[^>]*volume=\{0\.4\}[^>]*fade=\{\{ out: 0\.5 \}\}/);
    const mod = await evaluate(result.text);
    const reresolved = resolve(collectModule(mod, {}, { index: buildSourceIndex(result.text) }), manifest);
    expect(reresolved.errors).toEqual([]);
    expect(serialize(reresolved)).toEqual(serialize(exec.state()));
  });

  it("re-resolving the folded text equals the patched state", async () => {
    const exec = fixtureExecutor();
    exec.execute({ type: "clip/trim", params: { id: "c2", edge: "out", value: 4.4 } });
    exec.execute({ type: "text/setContent", params: { id: "t1", text: "Hello there" } });
    exec.execute({ type: "effect/add", params: { id: "c3", effect: { type: "grain", amount: 0.2 } } });
    exec.execute({ type: "element/remove", params: { id: "g1" } });
    exec.execute({ type: "marker/add", params: { markerId: "m2", start: 6, label: "beat" } });
    const result = foldToSource(fixtureText, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    const mod = await evaluate(result.text);
    const index = buildSourceIndex(result.text);
    const reresolved = resolve(collectModule(mod, {}, { index }), manifest);
    expect(reresolved.errors).toEqual([]);
    expect(lint(result.text, { manifest }).filter((d) => d.severity === "error")).toEqual([]);
    expect(serialize(reresolved, false)).toEqual(serialize(exec.state(), false));
    expect(result.text).toContain('speed={1.2} effects={[{ type: "grain", amount: 0.2 }]} />');
    expect(result.text).not.toContain('<Gap id="g1"');
  });

  it("bakes a generated element before editing it", () => {
    const exec = fixtureExecutor();
    expect(exec.execute({ type: "element/update", params: { id: "b1", props: { style: { size: 40 } } } }).ok).toBe(
      true,
    );
    const result = foldToSource(fixtureText, exec.log(), exec.state());
    expect(result.baked).toContain("b1");
    expect(result.text).not.toContain('<Badge id="b1"');
    expect(result.text).toContain('<Title id="b1"');
    expect(result.text).toContain("style={{ size: 40 }}");
    expect(buildSourceIndex(result.text).elements.get("b1")?.props.get("style")?.literal).toEqual({ size: 40 });
  });

  it("writes a style key that reads one of the file's props into defaults, and the others in place", () => {
    const exec = fixtureExecutor();
    const style = { color: "#00ff00", size: 70 };
    expect(exec.execute({ type: "element/update", params: { id: "t1", props: { style } } }).ok).toBe(true);
    const result = foldToSource(fixtureText, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    expect(result.text).toContain('export const defaults = { title: "Why we built it", accent: "#00ff00" };');
    expect(result.text).toContain("style={{ color: accent, size: 70 }}");
    const index = buildSourceIndex(result.text);
    expect(index.elements.get("t1")?.boundProps).toEqual({ "style.color": "accent" });
    expect(index.elements.get("t1")?.lockedProps).toEqual([]);
  });

  it("writes a Layer's handles into the component tag", () => {
    const exec = fixtureExecutor();
    expect(exec.execute({ type: "layer/setProps", params: { id: "l1", props: { to: 900, label: "go" } } }).ok).toBe(
      true,
    );
    const result = foldToSource(fixtureText, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    expect(result.text).toContain('<Counter from={0} to={900} label="go" />');
    expect(changedLines(fixtureText, result.text)).toBe(1);
    expect(buildSourceIndex(result.text).elements.get("l1")?.interior?.props.get("to")?.literal).toBe(900);
  });

  it("rewrites the defaults literal for the tweaks panel", () => {
    const exec = fixtureExecutor();
    exec.execute({ type: "composition/setProps", params: { defaults: { title: "Changed", accent: "#123456" } } });
    const result = foldToSource(fixtureText, exec.log(), exec.state());
    expect(result.text).toContain('export const defaults = { title: "Changed", accent: "#123456" };');
  });

  it("writes a deleted clip back once when the delete is undone", async () => {
    const exec = fixtureExecutor();
    const before = serialize(exec.state());
    expect(exec.execute({ type: "element/remove", params: { id: "c3" } }).ok).toBe(true);
    expect(exec.undo()?.ok).toBe(true);
    const result = foldToSource(fixtureText, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    expect(result.text.match(/<Clip id="c3"/g)).toHaveLength(1);
    const mod = await evaluate(result.text);
    const reresolved = resolve(collectModule(mod, {}, { index: buildSourceIndex(result.text) }), manifest);
    expect(reresolved.errors).toEqual([]);
    expect(timeline(serialize(reresolved))).toEqual(timeline(before));
    expect(result.baked).toEqual(["b2"]);
  });

  it("writes an edit to a clip whose delete was undone, on the one clip", async () => {
    const exec = fixtureExecutor();
    expect(exec.execute({ type: "element/remove", params: { id: "c3" } }).ok).toBe(true);
    expect(exec.undo()?.ok).toBe(true);
    expect(exec.execute({ type: "clip/setSpeed", params: { id: "c3", speed: 1.5 } }).ok).toBe(true);
    const result = foldToSource(fixtureText, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    expect(result.text.match(/<Clip id="c3"/g)).toHaveLength(1);
    expect(result.text).toMatch(/<Clip id="c3"[^>]*speed=\{1\.5\}/);
    const mod = await evaluate(result.text);
    const reresolved = resolve(collectModule(mod, {}, { index: buildSourceIndex(result.text) }), manifest);
    expect(reresolved.errors).toEqual([]);
    expect(timeline(serialize(reresolved))).toEqual(timeline(serialize(exec.state())));
  });

  it("writes a clip back once, with the trim it had, when its delete is undone", async () => {
    const exec = fixtureExecutor();
    expect(exec.execute({ type: "clip/trim", params: { id: "c3", edge: "out", value: 25 } }).ok).toBe(true);
    expect(exec.execute({ type: "element/remove", params: { id: "c3" } }).ok).toBe(true);
    expect(exec.undo()?.ok).toBe(true);
    const result = foldToSource(fixtureText, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    expect(result.text.match(/<Clip id="c3"/g)).toHaveLength(1);
    expect(result.text).toContain('<Clip id="c3" src="asset:interview" in="shot:2" out={25} speed={1.2} />');
    const mod = await evaluate(result.text);
    const reresolved = resolve(collectModule(mod, {}, { index: buildSourceIndex(result.text) }), manifest);
    expect(reresolved.errors).toEqual([]);
    expect(timeline(serialize(reresolved))).toEqual(timeline(serialize(exec.state())));
  });

  it("writes a clip back once when a delete is undone after an element was added inside it", async () => {
    // The clip put back is not the file's clip (it has a keyframe the file lacks): it is printed anew, the old one goes.
    const exec = fixtureExecutor();
    const add = { id: "c3", path: "transform.opacity", at: 0, value: 0 };
    expect(exec.execute({ type: "key/add", params: add }).ok).toBe(true);
    expect(exec.execute({ type: "element/remove", params: { id: "c3" } }).ok).toBe(true);
    expect(exec.undo()?.ok).toBe(true);
    const result = foldToSource(fixtureText, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    expect(result.text.match(/<Clip id="c3"/g)).toHaveLength(1);
    expect(result.text.match(/transform=\{\{ opacity: \[\{ at: 0, value: 0 \}\] \}\}/g)).toHaveLength(1);
    const mod = await evaluate(result.text);
    const reresolved = resolve(collectModule(mod, {}, { index: buildSourceIndex(result.text) }), manifest);
    expect(reresolved.errors).toEqual([]);
    expect(timeline(serialize(reresolved))).toEqual(timeline(serialize(exec.state())));
  });

  it("leaves the log as it was, so a second save writes the defaults again", () => {
    const exec = fixtureExecutor();
    exec.execute({ type: "composition/setProps", params: { defaults: { title: "Changed", accent: "#123456" } } });
    const line = 'export const defaults = { title: "Changed", accent: "#123456" };';
    expect(foldToSource(fixtureText, exec.log(), exec.state()).text).toContain(line);
    expect(foldToSource(fixtureText, exec.log(), exec.state()).text).toContain(line);
    expect(exec.log().net.get("composition")?.props.has("$defaults")).toBe(true);
  });

  it("writes the defaults when the save bakes an element first", () => {
    // The round after the bake folds the log again and must still find the defaults in it.
    const exec = fixtureExecutor();
    exec.execute({ type: "composition/setProps", params: { defaults: { title: "Changed", accent: "#123456" } } });
    expect(exec.execute({ type: "element/update", params: { id: "b1", props: { style: { size: 40 } } } }).ok).toBe(
      true,
    );
    const result = foldToSource(fixtureText, exec.log(), exec.state());
    expect(result.baked).toContain("b1");
    expect(result.text).toContain('export const defaults = { title: "Changed", accent: "#123456" };');
  });

  it("writes a settings change and an edit to a style key bound to the settings into one defaults literal", () => {
    const exec = fixtureExecutor();
    exec.execute({ type: "composition/setProps", params: { defaults: { title: "Changed", accent: "#123456" } } });
    const style = { color: "#abcdef", size: 64 };
    expect(exec.execute({ type: "element/update", params: { id: "t1", props: { style } } }).ok).toBe(true);
    const result = foldToSource(fixtureText, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    expect(result.text).toContain('export const defaults = { title: "Changed", accent: "#abcdef" };');
    expect(result.text).toContain("style={{ color: accent, size: 64 }}");
  });

  it("writes a style key bound to the settings and then a settings change into one defaults literal", () => {
    const exec = fixtureExecutor();
    const style = { color: "#abcdef", size: 70 };
    expect(exec.execute({ type: "element/update", params: { id: "t1", props: { style } } }).ok).toBe(true);
    exec.execute({ type: "composition/setProps", params: { defaults: { title: "Changed", accent: "#123456" } } });
    const result = foldToSource(fixtureText, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    // The title's colour is what the editor shows: the edit, not the settings' accent.
    expect(exec.state().tree.byId.get("t1")?.props.style).toMatchObject({ color: "#abcdef" });
    expect(result.text).toContain('export const defaults = { title: "Changed", accent: "#abcdef" };');
    expect(result.text).toContain("style={{ color: accent, size: 70 }}");
    expect(lint(result.text, { manifest }).filter((d) => d.severity === "error")).toEqual([]);
  });

  it.each(["A &amp; B", "1 &lt; 2", "salt & pepper", "&#169; &copy;"])(
    "writes string props with %s so the file reads them back unchanged",
    async (words) => {
      const exec = fixtureExecutor();
      const content = `<svg viewBox='0 0 10 10'><text>${words}</text></svg>`;
      expect(exec.execute({ type: "element/update", params: { id: "v1", props: { content } } }).ok).toBe(true);
      expect(exec.execute({ type: "track/rename", params: { trackId: "main", name: words } }).ok).toBe(true);
      expect(exec.execute({ type: "track/rename", params: { trackId: "music", name: words } }).ok).toBe(true);
      expect(exec.execute({ type: "marker/add", params: { markerId: "m2", start: 6, label: words } }).ok).toBe(true);
      const result = foldToSource(fixtureText, exec.log(), exec.state());
      expect(result.skipped).toEqual([]);
      const mod = await evaluate(result.text);
      const reresolved = resolve(collectModule(mod, {}, { index: buildSourceIndex(result.text) }), manifest);
      expect(reresolved.tree.byId.get("v1")?.props.content).toBe(content);
      expect(reresolved.tree.byId.get("main")?.props.name).toBe(words);
      expect(reresolved.tree.byId.get("music")?.props.name).toBe(words);
      expect(reresolved.tree.byId.get("m2")?.props.label).toBe(words);
    },
  );

  it.each([
    "{50%}",
    "a } b",
    "x > y",
    "<b>",
    '"quoted" {x}',
    // JSX joins lines with a space, decodes entities and trims the ends of a line: all of these must come back as typed.
    "line one\nline two",
    "carriage\r\nreturn",
    "Tom &amp; Jerry",
    "salt & pepper",
    "  padded  ",
  ])("writes title text %s so the file reads it back unchanged", (words) => {
    const file = `import { Composition, Title, Track } from "@uberscene/kit";

export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="t" layout="free">
        <Title id="full" start={0} duration={1}>Hi</Title>
        <Title id="empty" start={0} duration={1} />
      </Track>
    </Composition>
  );
}
`;
    const exec = new Executor({ tree: collectModule(loadModule(file) as never), manifest: { assets: {} } });
    expect(exec.execute({ type: "text/setContent", params: { id: "full", text: words } }).ok).toBe(true);
    expect(exec.execute({ type: "text/setContent", params: { id: "empty", text: words } }).ok).toBe(true);
    const result = foldToSource(file, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    expect(lint(result.text).filter((d) => d.severity === "error")).toEqual([]);
    // Babel reads a bare `}` or `>` in JSX text; TypeScript, which compiles the file, does not.
    const compiled = ts.transpileModule(result.text, {
      fileName: "video.tsx",
      reportDiagnostics: true,
      compilerOptions: { jsx: ts.JsxEmit.Preserve },
    });
    expect(compiled.diagnostics?.map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"))).toEqual([]);
    const reloaded = resolve(collectModule(loadModule(result.text) as never), { assets: {} });
    expect(reloaded.errors).toEqual([]);
    expect(reloaded.tree.byId.get("full")?.text).toBe(words);
    expect(reloaded.tree.byId.get("empty")?.text).toBe(words);
  });

  it("prints props and elements", () => {
    expect(printProp("src", "asset:a")).toBe('src="asset:a"');
    expect(printProp("reverse", true)).toBe("reverse");
    expect(printProp("transform", { scale: 1.1 })).toBe("transform={{ scale: 1.1 }}");
    expect(printElement({ id: "t", kind: "title", props: { id: "t", duration: 2 }, text: "Hi" })).toBe(
      '<Title id="t" duration={2}>Hi</Title>',
    );
    expect(
      applyEdits("abcdef", [
        { kind: "text", id: "x", range: [1, 3], text: "XY" },
        { kind: "insert", id: "y", range: [5, 5], text: "!" },
      ]),
    ).toBe("aXYde!f");
  });
});

describe("fold, layout conversion, flatten and extract", () => {
  const cases: {
    name: string;
    actions: Parameters<ReturnType<typeof fixtureExecutor>["execute"]>[0][];
    expect: (text: string) => void;
  }[] = [
    {
      name: "sequence → free",
      actions: [{ type: "track/setLayout", params: { trackId: "main", layout: "free" } }],
      expect: (text) => {
        expect(text).toContain('<Track id="main" name="Main" layout="free">');
        expect(text).toContain('<Transition id="x1" type="crossfade" duration={0.5} on="c1" edge="out" />');
        expect(text).toMatch(/<Clip\s+id="c2"\s+src="asset:city"\s+duration=\{3\.5\}[^>]*\sstart=\{5\}\s*\/>/);
        expect(text).not.toContain('<Gap id="g1"');
      },
    },
    {
      name: "free → sequence with a reorder and a gap",
      actions: [
        { type: "track/add", params: { trackId: "f", layout: "free" } },
        { type: "clip/add", params: { id: "fb", trackId: "f", src: "asset:city", place: { start: 4 }, in: 0, out: 2 } },
        { type: "clip/add", params: { id: "fa", trackId: "f", src: "asset:city", place: { start: 0 }, in: 0, out: 2 } },
        { type: "track/setLayout", params: { trackId: "f", layout: "sequence" } },
      ],
      expect: (text) => {
        expect(text).toContain(
          '<Track id="f">\n        <Clip id="fa" src="asset:city" in={0} out={2} />\n        <Gap id="gap-f-1" duration={2} />\n        <Clip id="fb" src="asset:city" in={0} out={2} />\n      </Track>',
        );
      },
    },
    {
      name: "flatten",
      actions: [{ type: "multicam/flatten", params: { id: "mc1" } }],
      expect: (text) => {
        expect(text).not.toContain("<Multicam");
        expect(text).toContain(
          '<Clip id="mc1-cu1" src="asset:interview" in={0} duration={2} start={0} />\n        <Clip id="mc1-cu2" src="asset:city" in={2} duration={10} start={2} />',
        );
      },
    },
    {
      name: "extract",
      actions: [{ type: "nested/extract", params: { id: "n1" } }],
      expect: (text) => {
        expect(text).not.toContain('<Nested id="n1"');
        expect(text).toMatch(
          /<Gap id="n1-gap" duration=\{3\} \/>\n {6}<\/Track>\n {6}<Track id="n1-outro" layout="free">\n {8}<Clip id="n1-oc1" src="asset:city" in=\{0\} out=\{3\} start=\{14\.16666666666666\d\} volume=\{0\.8\} \/>\n {6}<\/Track>\n {6}<Track id="overlays"/,
        );
      },
    },
  ];
  for (const c of cases) {
    it(`${c.name} folds to a file that resolves to the same state`, async () => {
      const exec = fixtureExecutor();
      for (const a of c.actions) expect(exec.execute(a).ok, a.type).toBe(true);
      const result = foldToSource(fixtureText, exec.log(), exec.state());
      expect(result.skipped).toEqual([]);
      c.expect(result.text);
      const mod = await evaluate(result.text);
      const index = buildSourceIndex(result.text);
      const reresolved = resolve(collectModule(mod, {}, { index }), manifest);
      expect(reresolved.errors).toEqual([]);
      expect(lint(result.text, { manifest }).filter((d) => d.severity === "error")).toEqual([]);
      expect(serialize(reresolved, false)).toEqual(serialize(exec.state(), false));
    });
  }
});

async function evaluate(text: string): Promise<{
  default: (props: Record<string, unknown>) => React.ReactElement | null;
  defaults?: Record<string, unknown>;
}> {
  // Vitest transpiles TSX on import; write the folded text next to the fixture under a unique name.
  const { writeFileSync, mkdirSync, rmSync } = await import("node:fs");
  const { join } = await import("node:path");
  const dir = join(fixturesDir, ".tmp");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `folded-${Math.random().toString(36).slice(2)}.tsx`);
  writeFileSync(file, text);
  try {
    return (await import(/* @vite-ignore */ file)) as never;
  } finally {
    rmSync(file, { force: true });
  }
}

describe("fold, an element edited and then its track removed", () => {
  const file = `import { Composition, Title, Track } from "@uberscene/kit";

export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="keep" layout="free">
        <Title id="k" start={0} duration={1}>Kept</Title>
      </Track>
      <Track id="t" layout="free">
        <Title id="a" start={0} duration={1}>A</Title>
        <Title id="b" start={2} duration={1} style={{ size: 40 }} box={{ x: 10, y: 10 }}>B</Title>
      </Track>
    </Composition>
  );
}
`;
  const edits: ActionInput[] = [
    { type: "source/setProp", params: { id: "a", prop: "duration", value: 2 } },
    { type: "element/update", params: { id: "b", props: { style: { size: 64 } } } },
    { type: "box/update", params: { id: "b", box: { x: 40 } } },
    { type: "text/setContent", params: { id: "a", text: "Edited" } },
  ];
  const open = () => new Executor({ tree: collectModule(loadModule(file) as never), manifest: { assets: {} } });

  it.each(edits.map((e) => [e.type, e] as const))("folds after %s, without the track", (_, edit) => {
    const exec = open();
    expect(exec.execute(edit).ok).toBe(true);
    expect(exec.execute({ type: "track/remove", params: { trackId: "t" } }).ok).toBe(true);
    const result = foldToSource(file, exec.log(), exec.state());
    expect(result.text).not.toContain('id="t"');
    expect(result.text).not.toContain('id="a"');
    expect(result.text).toContain('<Title id="k" start={0} duration={1}>Kept</Title>');
    const reloaded = resolve(collectModule(loadModule(result.text) as never), { assets: {} });
    expect(reloaded.errors).toEqual([]);
    expect([...reloaded.items.keys()].sort()).toEqual([...exec.state().items.keys()].sort());
  });

  it("folds after every edit at once, and after undoing the removal keeps them all", () => {
    const exec = open();
    for (const e of edits) expect(exec.execute(e).ok).toBe(true);
    expect(exec.execute({ type: "track/remove", params: { trackId: "t" } }).ok).toBe(true);
    expect(() => foldToSource(file, exec.log(), exec.state())).not.toThrow();
    exec.undo();
    const back = foldToSource(file, exec.log(), exec.state()).text;
    expect(back).toContain('id="a" start={0} duration={2}');
    expect(back).toContain("size: 64");
    expect(back).toContain("x: 40");
  });
});

describe("fold under a composition written with an id", () => {
  const file = `import { Composition, Title, Track } from "@uberscene/kit";

export default function Video() {
  return (
    <Composition id="intro" fps={30} width={640} height={360}>
      <Track id="keep" layout="free">
        <Title id="k" start={0} duration={1}>Kept</Title>
      </Track>
      <Track id={\`written\`} layout="free">
        <Title id="w" start={0} duration={1}>Written</Title>
      </Track>
    </Composition>
  );
}
`;
  const open = () => new Executor({ tree: collectModule(loadModule(file) as never), manifest: { assets: {} } });

  it("files the composition's children under the composition, so a track added beside them is written", () => {
    const index = buildSourceIndex(file);
    expect(index.elements.get("keep")?.parent).toBe("composition");
    expect(index.elements.get("w")?.parent).toBe("written");
    const exec = open();
    expect(exec.execute({ type: "track/add", params: { trackId: "added", layout: "free" } }).ok).toBe(true);
    const result = foldToSource(file, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    expect(result.text).toContain('<Track id="added"');
  });
});

describe("fold of style keys removed together", () => {
  const file = `import { Composition, Title, Track } from "@uberscene/kit";

const font = "Inter";

export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="t" layout="free">
        <Title id="a" start={0} duration={1} style={{ size: 64,   color: "#ff0000",
          weight: 700, font }}>A</Title>
      </Track>
    </Composition>
  );
}
`;
  const open = () => new Executor({ tree: collectModule(loadModule(file) as never), manifest: { assets: {} } });

  it.each([
    [["size", "color"], "style={{ weight: 700, font }}"],
    [["color", "weight"], "style={{ size: 64, font }}"],
    [["size", "color", "weight"], "style={{ font }}"],
    [["size", "weight"], `style={{ color: "#ff0000", font }}`],
  ])("removes %j whole", (gone, written) => {
    const exec = open();
    const style: Record<string, string | number> = { size: 64, color: "#ff0000", weight: 700, font: "Inter" };
    for (const key of gone) delete style[key];
    expect(exec.execute({ type: "element/update", params: { id: "a", props: { style } } }).ok).toBe(true);
    const result = foldToSource(file, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    expect(result.text).toContain(written);
  });
});

describe("fold of edits undone", () => {
  const file = `import { Composition, Title, Track } from "@uberscene/kit";

export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="t" layout="free">
        <Title id="a" start={0} duration={1.50} box={{
          x: 10, // left edge
          y: 20,
        }}>
          Two
          lines
        </Title>
      </Track>
    </Composition>
  );
}
`;
  const open = () =>
    new Executor({
      tree: collectModule(loadModule(file) as never, {}, { index: buildSourceIndex(file) }),
      manifest: { assets: {} },
    });
  const edits: ActionInput[] = [
    { type: "source/setProp", params: { id: "a", prop: "duration", value: 2 } },
    { type: "box/update", params: { id: "a", box: { x: 40 } } },
    { type: "text/setContent", params: { id: "a", text: "Edited" } },
  ];

  it("leaves the file byte for byte as it was: spelling, lines and comments", () => {
    const exec = open();
    for (const edit of edits) expect(exec.execute(edit).ok).toBe(true);
    for (const _ of edits) exec.undo();
    const result = foldToSource(file, exec.log(), exec.state());
    expect(result.skipped).toEqual([]);
    expect(result.text).toBe(file);
  });

  it.each(edits.map((e) => [e.type, e] as const))("leaves the rest as written when only %s stays", (_, kept) => {
    const exec = open();
    for (const edit of edits) expect(exec.execute(edit).ok).toBe(true);
    for (const _ of edits) exec.undo();
    expect(exec.execute(kept).ok).toBe(true);
    const text = foldToSource(file, exec.log(), exec.state()).text;
    if (kept.type !== "source/setProp") expect(text).toContain("duration={1.50}");
    if (kept.type !== "box/update") expect(text).toContain("x: 10, // left edge");
    if (kept.type !== "text/setContent") expect(text).toContain("          Two\n          lines\n");
  });
});

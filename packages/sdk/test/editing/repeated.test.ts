// Edits to elements a `.map` over an `as const` list makes, written back into the file: "entry, else unroll". A prop
// that is a plain read of the entry is written into the entry, and the map stays. Anything else (a shared or computed
// prop, a removal, a move, a split, a new id, `source/unroll`) unrolls the map into written-out elements first, then
// writes the edit there. Every case reads the written file back and checks it holds the timeline the editor holds.
import { describe, expect, it } from "vitest";

import {
  type ActionInput,
  buildSourceIndex,
  collectModule,
  Executor,
  foldToSource,
  lint,
  loadModule,
  resolve,
} from "@uberscene/sdk";

import { manifest, serialize } from "../helpers";
import { type CorpusFile, executorFor, folder, resolveText } from "./corpus";

const FILE = `import { Clip, Composition, Track } from "@uberscene/kit";

const FADE = 0.5;
/** The shots, each with where it starts in the footage. */
const SHOTS = [
  { key: "hook", at: 2 },
  { key: "points", at: 6 },
  { key: "twist", at: 10 },
] as const;

export default function Video() {
  return (
    <Composition fps={30} width={1920} height={1080}>
      <Track id="main">
        <Clip id="intro" src="asset:city" in={0} duration={2} />
        {SHOTS.map((s, i) => (
          <Clip
            key={s.key}
            id={\`shot-\${s.key}\`}
            src="asset:city"
            in={s.at}
            duration={2}
            volume={i / 10 + FADE}
          />
        ))}
        <Clip id="outro" src="asset:city" in={0} duration={2} />
      </Track>
    </Composition>
  );
}
`;

const treeOf = (text: string) => collectModule(loadModule(text) as never, {}, { index: buildSourceIndex(text) });
const executor = (text = FILE) => new Executor({ tree: treeOf(text), manifest, now: () => 0 });

/** Runs the actions, writes them back, and checks the file read back holds the editor's timeline. */
function written(actions: readonly ActionInput[], text = FILE): string {
  const exec = executor(text);
  for (const action of actions) {
    const result = exec.execute(action);
    expect(result.errors ?? []).toEqual([]);
    expect(result.ok).toBe(true);
  }
  const folded = foldToSource(text, exec.log(), exec.state());
  expect(folded.skipped).toEqual([]);
  const back = resolve(treeOf(folded.text), manifest);
  expect(back.errors).toEqual([]);
  expect(serialize(back)).toEqual(serialize(exec.state()));
  expect(lint(folded.text, { manifest }).filter((d) => d.severity === "error")).toEqual([]);
  return folded.text;
}

/** The three written-out clips an unroll leaves, as they read before any edit. */
const UNROLLED = [
  '<Clip id="shot-hook" src="asset:city" in={2} duration={2} volume={0 / 10 + FADE} />',
  '<Clip id="shot-points" src="asset:city" in={6} duration={2} volume={1 / 10 + FADE} />',
  '<Clip id="shot-twist" src="asset:city" in={10} duration={2} volume={2 / 10 + FADE} />',
];
/** One line per element: the unrolled clips print on one line each, whatever the formatter later makes of them. */
const flat = (text: string) => text.replace(/\n\s*(?=[a-z/]|>)/g, " ");

describe("an edit to an element a .map makes", () => {
  it("writes a prop that reads the entry into the entry, tidied, and leaves the map", () => {
    const text = written([{ type: "source/setProps", params: { id: "shot-points", props: { in: 6.1 + 0.2 } } }]);
    expect(text).toBe(FILE.replace('{ key: "points", at: 6 }', '{ key: "points", at: 6.3 }'));
  });

  it("writes nothing back for an edit undone", () => {
    const exec = executor();
    exec.execute({ type: "source/setProps", params: { id: "shot-points", props: { in: 7 } } });
    exec.undo();
    expect(foldToSource(FILE, exec.log(), exec.state()).text).toBe(FILE);
  });

  it("unrolls the map for a shared prop, then writes it on that element alone", () => {
    const text = written([{ type: "source/setProps", params: { id: "shot-points", props: { duration: 3 } } }]);
    expect(text).not.toContain("SHOTS");
    expect(flat(text)).toContain(UNROLLED[0]);
    expect(flat(text)).toContain(UNROLLED[1]!.replace("duration={2}", "duration={3}"));
    expect(flat(text)).toContain(UNROLLED[2]);
    // Its only use gone, the list goes with its doc comment; what the elements still read stays.
    expect(text).not.toContain("The shots");
    expect(text).toContain("const FADE = 0.5;");
  });

  it("unrolls the map for a computed prop, and writes the value over the expression", () => {
    const text = written([{ type: "audio/setVolume", params: { id: "shot-twist", volume: 0.25 } }]);
    expect(flat(text)).toContain('<Clip id="shot-twist" src="asset:city" in={10} duration={2} volume={0.25} />');
    expect(flat(text)).toContain(UNROLLED[0]);
  });

  it("unrolls the map to delete one of its elements", () => {
    const text = written([{ type: "element/remove", params: { id: "shot-points" } }]);
    expect(text).not.toContain("shot-points");
    expect(flat(text)).toContain(UNROLLED[0]);
    expect(flat(text)).toContain(UNROLLED[2]);
  });

  it("unrolls the map to move one of its elements", () => {
    const text = written([{ type: "clip/move", params: { id: "shot-twist", place: { after: "intro" } } }]);
    const at = (id: string) => text.indexOf(`id="${id}"`);
    expect(at("intro")).toBeLessThan(at("shot-twist"));
    expect(at("shot-twist")).toBeLessThan(at("shot-hook"));
    expect(text).not.toContain("SHOTS.map");
  });

  it("unrolls the map to put an element after one of its elements", () => {
    const text = written([{ type: "clip/move", params: { id: "intro", place: { after: "shot-points" } } }]);
    const at = (id: string) => text.indexOf(`id="${id}"`);
    expect(at("shot-points")).toBeLessThan(at("intro"));
    expect(at("intro")).toBeLessThan(at("shot-twist"));
  });

  it("unrolls the map to split one of its elements", () => {
    const text = written([{ type: "clip/split", params: { id: "shot-hook", at: 3, newId: "shot-hook-b" } }]);
    expect(text).toContain('id="shot-hook-b"');
    expect(text).not.toContain("SHOTS.map");
  });

  it("unrolls the map to give one of its elements a new id", () => {
    const exec = executor();
    exec.execute({ type: "source/setProp", params: { id: "shot-hook", prop: "id", value: "opening" } });
    const folded = foldToSource(FILE, exec.log(), exec.state());
    expect(folded.skipped).toEqual([]);
    expect(folded.text).not.toContain("SHOTS.map");
    expect(flat(folded.text)).toContain(UNROLLED[0]!.replace('id="shot-hook"', 'id="opening"'));
    expect(flat(folded.text)).toContain(UNROLLED[1]);
  });

  it("unrolls the map on purpose with source/unroll, changing nothing else", () => {
    const text = written([{ type: "source/unroll", params: { id: "shot-points" } }]);
    for (const line of UNROLLED) expect(flat(text)).toContain(line);
    expect(text).not.toContain("SHOTS");
    expect(text).not.toContain("key=");
  });

  it("unrolls the map, then writes the rest of the edits made after it", () => {
    const text = written([
      { type: "source/unroll", params: { id: "shot-points" } },
      { type: "source/setProps", params: { id: "shot-hook", props: { in: 2.5 } } },
    ]);
    expect(flat(text)).toContain(
      '<Clip id="shot-hook" src="asset:city" in={2.5} duration={2} volume={0 / 10 + FADE} />',
    );
  });

  it("keeps the list when other code reads it, and unrolls for a prop the entry no longer owns alone", () => {
    const shared = FILE.replace(
      '<Clip id="outro" src="asset:city" in={0} duration={2} />',
      '<Clip id="outro" src="asset:city" in={SHOTS[0].at} duration={2} />',
    );
    const text = written([{ type: "source/setProps", params: { id: "shot-points", props: { in: 7 } } }], shared);
    expect(text).toContain("const SHOTS = [");
    expect(text).not.toContain("SHOTS.map");
    expect(flat(text)).toContain(
      '<Clip id="shot-points" src="asset:city" in={7} duration={2} volume={1 / 10 + FADE} />',
    );
  });

  it("refuses source/unroll on an element no .map makes", () => {
    const exec = executor();
    const result = exec.execute({ type: "source/unroll", params: { id: "intro" } });
    expect(result.ok).toBe(false);
    expect(result.errors?.[0]?.message).toContain("is not made by a .map");
  });

  it("writes the entries' text, nested reads and the index out when it unrolls", () => {
    const text = `import { Composition, Title, Track } from "@uberscene/kit";

const LINES = [
  { id: "first", say: "Hello", box: { x: 100, y: 200 } },
  { id: "second", say: "Bye", box: { x: 300, y: 400 } },
] as const;

export default function Video() {
  return (
    <Composition fps={30} width={1920} height={1080}>
      <Track id="words" layout="free">
        {LINES.map((line, n) => (
          <Title key={line.id} id={line.id} start={n * 2} duration={2} box={{ x: line.box.x, y: line.box.y + 10 }}>
            {line.say}
          </Title>
        ))}
      </Track>
    </Composition>
  );
}
`;
    const out = written([{ type: "source/unroll", params: { id: "second" } }], text);
    expect(out).toContain(`        <Title id="first" start={0 * 2} duration={2} box={{ x: 100, y: 200 + 10 }}>
          Hello
        </Title>
        <Title id="second" start={1 * 2} duration={2} box={{ x: 300, y: 400 + 10 }}>
          Bye
        </Title>
      </Track>`);
  });
});

describe("the repeated clips of a carousel", () => {
  // Not in the editing corpus, whose other suites hold recordings of the files in it: read here on its own.
  const file = folder("examples/shorts", ["carousels"]).find((f) =>
    f.name.endsWith("carousels/ai-edit.tsx"),
  ) as CorpusFile;

  it.each([
    ["unrolled on purpose", { type: "source/unroll", params: { id: "points-short" } }],
    ["one retimed", { type: "source/setProps", params: { id: "points-short", props: { in: 18 } } }],
    ["one deleted", { type: "element/remove", params: { id: "twist-short" } }],
  ] as const)("writes back %s", (_name, action) => {
    const exec = executorFor(file);
    expect(exec.execute(action as ActionInput).ok).toBe(true);
    const folded = foldToSource(file.text, exec.log(), exec.state());
    expect(folded.skipped).toEqual([]);
    expect(folded.text).not.toContain("THUMB_CLIPS");
    expect(folded.text).toContain("{...boxClip(THUMBS[0]!, TALL)}");
    const back = resolveText(folded.text, file.manifest, file.files);
    expect(back.errors).toEqual([]);
    expect(serialize(back)).toEqual(serialize(exec.state()));
  });
});

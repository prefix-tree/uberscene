// A `.map` over a list the file declares at the top as `const LIST = [ … ] as const`, with each id read from a literal
// field of the entry: the index expands it into one site per entry, the lint accepts it, the resolver gives each
// element the same id and parent. Any other `.map` in the default export is reported, saying what it lacks.
import { describe, expect, it } from "vitest";

import { buildSourceIndex, collectModule, lint, loadModule, resolve } from "@uberscene/sdk";

import { manifest } from "./helpers";

const file = (
  lists: string,
  body: string,
  extra = "",
) => `import { Clip, Composition, Title, Track } from "@uberscene/kit";

${lists}
${extra}
export default function Video() {
  return (
    <Composition fps={30} width={1920} height={1080}>
      <Track id="main">
        <Clip id="intro" src="asset:city" in={0} duration={2} />
        ${body}
        <Clip id="outro" src="asset:city" in={0} duration={2} />
      </Track>
    </Composition>
  );
}
`;

const SHOTS = `const SHOTS = [
  { key: "hook", at: 2, label: "Hook" },
  { key: "points", at: 6, label: "Points" },
  { key: "twist", at: 10, label: "Twist" },
] as const;`;

const MAP = `{SHOTS.map((s, i) => (
          <Clip key={s.key} id={\`shot-\${s.key}\`} src="asset:city" in={s.at} duration={2} volume={i / 10} />
        ))}`;

const literalIds = (text: string) =>
  lint(text, { manifest, rules: ["literal-ids"] }).map((d) => `${d.severity}: ${d.message}`);

describe("the source index of a .map over an as const list", () => {
  const text = file(SHOTS, MAP);
  const index = buildSourceIndex(text);

  it("has one site per entry, with the id the entry gives it, in its place among its siblings", () => {
    const sites = [...index.elements.values()].filter((s) => s.parent === "main");
    expect(sites.map((s) => [s.id, s.siblingIndex, s.repeat?.index ?? null])).toEqual([
      ["intro", 0, null],
      ["shot-hook", 1, 0],
      ["shot-points", 2, 1],
      ["shot-twist", 3, 2],
      ["outro", 4, null],
    ]);
    expect(index.anonymous).toEqual([]);
    expect(index.idSites.map((s) => s.id)).toEqual([
      "main",
      "intro",
      "shot-hook",
      "shot-points",
      "shot-twist",
      "outro",
    ]);
  });

  it("marks each site with its list, entry and map", () => {
    const site = index.elements.get("shot-points")!;
    const repeat = site.repeat!;
    expect([repeat.list, repeat.index, repeat.count, repeat.param, repeat.indexParam]).toEqual([
      "SHOTS",
      1,
      3,
      "s",
      "i",
    ]);
    expect(text.slice(...repeat.entryRange)).toBe('{ key: "points", at: 6, label: "Points" }');
    expect(text.slice(...repeat.mapRange)).toMatch(/^\{SHOTS\.map\(\(s, i\) => \([\s\S]*\)\)\}$/);
    expect(text.slice(...repeat.bodyRange)).toMatch(/^<Clip key=\{s\.key\}[\s\S]*\/>$/);
    expect(text.slice(...repeat.declarationRange)).toBe(SHOTS);
    // Its props lock nothing: an edit writes into the entry, or unrolls the map.
    expect(site.lockedProps).toEqual([]);
  });

  it("records which props read the entry: a plain read stands at the entry's value, the rest as written", () => {
    const site = index.elements.get("shot-points")!;
    const read = site.props.get("in")!;
    expect([read.entryField, read.literal, read.isExpression]).toEqual(["at", 6, false]);
    expect(text.slice(...read.valueRange!)).toBe("6");
    expect(text.slice(...read.range)).toBe("in={s.at}");
    expect(site.props.get("duration")).toMatchObject({ literal: 2, isExpression: false });
    expect(site.props.get("duration")?.entryField).toBeUndefined();
    expect(site.props.get("volume")).toMatchObject({ isExpression: true });
    // React's key is no prop of the element.
    expect(site.props.has("key")).toBe(false);
  });

  it("reads a field read twice, or a list read elsewhere, as written: a write there would change more than one prop", () => {
    const twice = buildSourceIndex(
      file(SHOTS, `{SHOTS.map((s) => <Clip key={s.key} id={s.key} src="asset:city" in={s.at} out={s.at + 2} />)}`),
    );
    expect(twice.elements.get("hook")?.props.get("in")?.entryField).toBeUndefined();
    const shared = buildSourceIndex(
      file(
        SHOTS,
        `{SHOTS.map((s) => <Clip key={s.key} id={s.key} src="asset:city" in={s.at} duration={2} />)}`,
        "const FIRST = SHOTS[0].at;\nvoid FIRST;\n",
      ),
    );
    expect(shared.elements.get("hook")?.props.get("in")?.entryField).toBeUndefined();
  });

  it("reads each entry's text for an element whose children read it", () => {
    const titles = buildSourceIndex(
      file(SHOTS, `{SHOTS.map((s) => <Title key={s.key} id={\`title-\${s.key}\`} duration={1}>{s.label}</Title>)}`),
    );
    expect(titles.elements.get("title-twist")?.text).toBe("Twist");
  });

  it("calls a helper written in the map once per entry, counted in the order the resolver calls them", () => {
    const text = file(
      SHOTS,
      `<Shot at={1} />
        {SHOTS.map((s) => <Shot key={s.key} at={s.at} />)}
        <Shot at={20} />`,
      `function Shot({ at }: { at: number }) {\n  return <Clip id={\`at-\${at}\`} src="asset:city" in={at} duration={1} />;\n}\n`,
    );
    const calls = buildSourceIndex(text).calls;
    expect(calls.map((c) => [c.callIndex, c.repeat?.index ?? null])).toEqual([
      [0, null],
      [1, 0],
      [2, 1],
      [3, 2],
      [4, null],
    ]);
  });

  it("gives the resolver's elements the same ids, parents and order, as literal elements", () => {
    const tree = collectModule(loadModule(text) as never, {}, { index });
    const state = resolve(tree, manifest);
    expect(state.errors).toEqual([]);
    const main = state.tracks.find((t) => t.id === "main")!;
    expect(main.items).toEqual(["intro", "shot-hook", "shot-points", "shot-twist", "outro"]);
    for (const id of ["shot-hook", "shot-points", "shot-twist"]) {
      const node = tree.byId.get(id)!;
      expect([node.editable, node.parent, index.elements.get(id)?.parent]).toEqual(["literal", "main", "main"]);
      expect(node.repeat).toEqual({ list: "SHOTS", index: index.elements.get(id)?.repeat?.index });
    }
    expect((state.items.get("shot-points")!.props as { in?: number }).in).toBe(6);
  });

  it("files the clips of a map written straight in the composition under the main track, spanning the map", () => {
    const text = `import { Clip, Composition } from "@uberscene/kit";

${SHOTS}

export default function Video() {
  return (
    <Composition fps={30} width={1920} height={1080}>
      {SHOTS.map((s) => (
        <Clip key={s.key} id={s.key} src="asset:city" in={s.at} duration={2} />
      ))}
    </Composition>
  );
}
`;
    const index = buildSourceIndex(text);
    const main = index.elements.get("main")!;
    expect(main.implicit).toBe(true);
    expect(text.slice(...main.range)).toMatch(/^\{SHOTS\.map[\s\S]*\)\)\}$/);
    expect(index.elements.get("twist")?.parent).toBe("main");
  });
});

describe("literal-ids and unique-ids on a .map", () => {
  it("accept an accepted map", () => {
    expect(literalIds(file(SHOTS, MAP))).toEqual([]);
    expect(
      literalIds(file(SHOTS, `{SHOTS.map((s) => <Clip key={s.key} id={s.key} src="asset:city" duration={1} />)}`)),
    ).toEqual([]);
  });

  const refused: readonly (readonly [string, string, string, string])[] = [
    [
      "a list that is not as const",
      SHOTS.replace(" as const", ""),
      MAP,
      "its id is made in a .map over SHOTS, which is not written `as const`",
    ],
    [
      "a list declared in the function",
      "",
      `{LOCAL.map((s) => <Clip key={s.key} id={s.key} src="asset:city" duration={1} />)}`,
      "its id is made in a .map over LOCAL, which is not declared at the top of this file",
    ],
    [
      "an id from the index",
      SHOTS,
      `{SHOTS.map((s, i) => <Clip key={s.key} id={\`shot-\${i}\`} src="asset:city" duration={1} />)}`,
      "its id reads the index `i`, which changes when the list does",
    ],
    [
      "a computed id",
      SHOTS,
      `{SHOTS.map((s) => <Clip key={s.key} id={s.key.toUpperCase()} src="asset:city" duration={1} />)}`,
      "its id is not built from fields of the entry",
    ],
    [
      "a field one entry lacks",
      `const SHOTS = [{ key: "a" }, { name: "b" }] as const;`,
      '{SHOTS.map((s: { key?: string }) => <Clip key={String(s)} id={`x-${s.key}`} src="asset:city" duration={1} />)}',
      "its id reads `s.key`, which entry 2 of SHOTS does not have",
    ],
    [
      "an entry that is not literal",
      `const AT = 4;\nconst SHOTS = [{ key: "a", at: 1 }, { key: "b", at: AT }] as const;`,
      `{SHOTS.map((s) => <Clip key={s.key} id={s.key} src="asset:city" in={s.at} duration={1} />)}`,
      'its id is made in a .map over SHOTS, which has an entry (2) whose "at" is not a literal value',
    ],
  ];

  it.each(refused)("report %s, saying what is accepted", (_name, lists, body, reason) => {
    const text = file(lists, body).replace(
      "  return (",
      lists === "" ? '  const LOCAL = [{ key: "a" }] as const;\n  return (' : "  return (",
    );
    const found = literalIds(text);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(`warning: <clip>: ${reason}`);
    expect(found[0]).toContain("so the editor cannot address or edit what it makes");
    expect(found[0]).toContain("`const LIST = [ … ] as const`");
    expect(found[0]).toContain("`id={item.id}`");
  });

  it("leave a .map in a helper alone: its elements are the helper's", () => {
    const text = file(
      "",
      "<Shots />",
      `function Shots() {\n  return <>{[1, 2].map((n) => <Clip key={n} id={\`n-\${n}\`} src="asset:city" duration={1} />)}</>;\n}\n`,
    );
    expect(literalIds(text)).toEqual([]);
  });

  it("report two entries that give the same id, at the second entry", () => {
    const lists = `const SHOTS = [
  { key: "a", at: 1 },
  { key: "a", at: 2 },
] as const;`;
    const text = file(lists, `{SHOTS.map((s) => <Clip key={s.at} id={s.key} src="asset:city" duration={1} />)}`);
    const found = lint(text, { manifest, rules: ["unique-ids"] });
    expect(found.map((d) => d.message)).toEqual(['id "a" is used more than once']);
    expect(text.slice(...found[0]!.range)).toBe('"a"');
    expect(text.slice(0, found[0]!.range[0]).split("\n").length).toBe(5);
    const templated = file(
      lists,
      `{SHOTS.map((s) => <Clip key={s.at} id={\`c-\${s.key}\`} src="asset:city" duration={1} />)}`,
    );
    const atEntry = lint(templated, { manifest, rules: ["unique-ids"] });
    expect(templated.slice(...atEntry[0]!.range)).toBe('{ key: "a", at: 2 }');
  });
});

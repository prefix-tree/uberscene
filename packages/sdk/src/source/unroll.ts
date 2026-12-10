// Unrolling a `.map` over a top-level `as const` list: the element written once becomes one written-out element per
// entry, each read of the entry replaced by the entry's literal value, the index by its number. An edit that cannot be
// written into an entry (a shared prop, a move, a removal) unrolls the map first and is then written as on any element;
// `source/unroll` does it on purpose. The list's declaration goes too when nothing else in the file reads it.
import traverseModule, { type NodePath } from "@babel/traverse";
import * as t from "@babel/types";

import type { Json } from "../patches/types";
import { lineRange, type SourceEdit } from "./edits";
import { indentOf, type SourceIndex } from "./index";
import type { Range } from "./parse";
import { isPlainAttribute, printLiteral } from "./print";
import { evalWith, type RepeatSite, topLevelLists } from "./repeat";

const traverse = ((traverseModule as unknown as { default?: typeof traverseModule }).default ??
  traverseModule) as typeof traverseModule;

const key = (r: Range) => `${r[0]}:${r[1]}`;
const inside = (r: Range, outer: Range) => r[0] >= outer[0] && r[1] <= outer[1];

/** The edits that unroll each `.map` the sites name (once each), and drop a list no other code reads. */
export function unrollEdits(index: SourceIndex, sites: readonly RepeatSite[]): SourceEdit[] {
  const wanted = new Map<string, RepeatSite>();
  for (const site of sites) wanted.set(key(site.mapRange), site);
  if (wanted.size === 0) return [];
  const found = new Map<string, NodePath<t.JSXExpressionContainer>>();
  traverse(index.ast, {
    JSXExpressionContainer(path) {
      const k = `${path.node.start}:${path.node.end}`;
      if (wanted.has(k)) found.set(k, path);
    },
  });
  const lists = topLevelLists(index.ast.program);
  const text = index.text;
  const edits: SourceEdit[] = [];
  const unrolled: Range[] = [];
  const listPaths = new Map<string, NodePath>();
  for (const [k, site] of wanted) {
    const path = found.get(k);
    const values = lists.get(site.list)?.values;
    if (!path || !values) continue;
    const call = path.get("expression") as NodePath<t.CallExpression>;
    const callback = call.get("arguments.0") as NodePath<t.ArrowFunctionExpression>;
    const body = callback.get("body") as NodePath<t.JSXElement>;
    const [param, indexParam] = callback.node.params as t.Identifier[];
    const target = indentOf(text, site.mapRange[0]) || leading(text, site.mapRange[0]);
    const printed = values.map((entry, i) =>
      printEntry(text, body, { param: param as t.Identifier, indexParam, entry, index: i }, target),
    );
    edits.push({ kind: "bake", id: site.list, range: site.mapRange, text: printed.join(`\n${target}`) });
    unrolled.push(site.mapRange);
    listPaths.set(site.list, call.get("callee.object") as NodePath);
  }
  // A list no code outside the unrolled maps reads goes with them, its doc comment too.
  for (const [name, at] of listPaths) {
    const list = lists.get(name);
    const binding = at.scope.getBinding(name);
    if (!list || !binding || list.exported) continue;
    const read = binding.referencePaths.some(
      (p) => !unrolled.some((r) => inside([p.node.start ?? 0, p.node.end ?? 0], r)),
    );
    if (read) continue;
    const statement = list.statement;
    let start = statement.start ?? 0;
    const doc = statement.leadingComments?.at(-1);
    if (doc?.type === "CommentBlock" && doc.value.startsWith("*") && /^\s*$/.test(text.slice(doc.end, start)))
      start = doc.start ?? start;
    const [from, to] = lineRange(text, [start, statement.end ?? 0]);
    // Between two blank lines, one of them goes with it.
    const blankAfter = /^[ \t]*\r?\n/.exec(text.slice(to));
    const end = blankAfter && /\n[ \t]*\r?\n$/.test(text.slice(0, from)) ? to + blankAfter[0].length : to;
    edits.push({ kind: "remove", id: name, range: [from, end], text: "" });
  }
  return edits;
}

interface Entry {
  readonly param: t.Identifier;
  readonly indexParam: t.Identifier | undefined;
  readonly entry: Json;
  readonly index: number;
}

/** The element written once, as it reads for one entry: every read of the entry and the index written out. */
function printEntry(text: string, body: NodePath<t.JSXElement>, at: Entry, target: string): string {
  const env = {
    param: at.param.name,
    ...(at.indexParam ? { indexParam: at.indexParam.name } : {}),
    entry: at.entry,
    index: at.index,
  };
  const reps: { from: number; to: number; text: string }[] = [];
  const ownParam = (p: NodePath<t.Identifier>, param: t.Identifier | undefined) =>
    param !== undefined && p.scope.getBinding(p.node.name)?.identifier === param;
  /** Whether an expression reads only the entry, the index and literals, through the callback's own bindings. */
  const ownReads = (p: NodePath): boolean => {
    let own = true;
    p.traverse({
      Identifier(q) {
        if (q.isReferencedIdentifier() && !ownParam(q, at.param) && !ownParam(q, at.indexParam)) own = false;
      },
    });
    if (p.isIdentifier()) return ownParam(p, at.param) || ownParam(p, at.indexParam);
    return own;
  };
  body.traverse({
    JSXAttribute(p) {
      const name = p.node.name;
      // React's `key` says which entry an element is: written out, there is nothing to tell apart.
      if (t.isJSXIdentifier(name, { name: "key" })) {
        let from = p.node.start ?? 0;
        while (from > 0 && /\s/.test(text[from - 1] as string)) from -= 1;
        reps.push({ from, to: p.node.end ?? 0, text: "" });
        p.skip();
        return;
      }
      const value = p.get("value");
      if (!value.isJSXExpressionContainer()) return;
      const expr = value.get("expression") as NodePath;
      const read = ownReads(expr) ? evalWith(expr.node, env) : { ok: false, value: undefined };
      if (!read.ok || read.value === undefined) return;
      const v = read.value;
      reps.push({
        from: value.node.start ?? 0,
        to: value.node.end ?? 0,
        text: typeof v === "string" && isPlainAttribute(v) ? `"${v}"` : `{${printLiteral(v)}}`,
      });
      p.skip();
    },
    JSXExpressionContainer(p) {
      if (!p.parentPath.isJSXElement() && !p.parentPath.isJSXFragment()) return;
      const expr = p.get("expression") as NodePath;
      const read = ownReads(expr) ? evalWith(expr.node, env) : { ok: false, value: undefined };
      if (!read.ok || (typeof read.value !== "string" && typeof read.value !== "number")) return;
      const s = String(read.value);
      reps.push({
        from: p.node.start ?? 0,
        to: p.node.end ?? 0,
        text: /[{}<>&\r\n]|^\s|\s$/.test(s) ? `{${JSON.stringify(s)}}` : s,
      });
      p.skip();
    },
    Identifier(p) {
      if (!p.isReferencedIdentifier()) return;
      if (ownParam(p, at.indexParam)) {
        reps.push({ from: p.node.start ?? 0, to: p.node.end ?? 0, text: String(at.index) });
        return;
      }
      if (!ownParam(p, at.param)) return;
      // The longest read of the entry it starts: `t.box.x` as the number, not the box then `.x`.
      let top: NodePath = p;
      while (top.parentPath?.isMemberExpression() && top.parentPath.node.object === top.node) {
        const next = top.parentPath;
        const computed = next.node.computed ? next.get("property") : null;
        if (computed && !Array.isArray(computed) && !ownReads(computed as NodePath)) break;
        if (!evalWith(next.node, env).ok) break;
        top = next;
      }
      const read = evalWith(top.node, env);
      if (!read.ok) return;
      const v = read.value as Json;
      let printed = typeof v === "number" && v < 0 ? `(${v})` : printLiteral(v);
      if (top === p && p.parentPath.isObjectProperty() && p.parentPath.node.shorthand)
        printed = `${p.node.name}: ${printed}`;
      reps.push({ from: top.node.start ?? 0, to: top.node.end ?? 0, text: printed });
    },
  });
  const start = body.node.start ?? 0;
  const end = body.node.end ?? 0;
  // Outermost first; a read inside one already written out (the `i` in `t.box[i]`) goes with it.
  reps.sort((a, b) => a.from - b.from || b.to - a.to);
  const kept: typeof reps = [];
  for (const r of reps) {
    const last = kept.at(-1);
    if (last && r.from < last.to) continue;
    kept.push(r);
  }
  let out = "";
  let at0 = start;
  for (const r of kept) {
    out += text.slice(at0, r.from) + r.text;
    at0 = r.to;
  }
  out += text.slice(at0, end);
  const base = indentOf(text, start) || leading(text, start);
  return out
    .split("\n")
    .map((line, i) => (i === 0 ? line : line.startsWith(base) ? target + line.slice(base.length) : line))
    .join("\n");
}

/** The whitespace a line starts with, for the line `pos` is on. */
function leading(text: string, pos: number): string {
  const lineStart = text.lastIndexOf("\n", pos - 1) + 1;
  return /^[ \t]*/.exec(text.slice(lineStart))?.[0] ?? "";
}

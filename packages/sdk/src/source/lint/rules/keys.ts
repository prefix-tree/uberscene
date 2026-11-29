// Two keys of a list of points move point by point only when they have as many points; otherwise the shape jumps at
// the later key. That is legal (a cut to another shape), but written by mistake it looks like a morph that fails, so
// it is reported where it is written. Which values are lists of points comes from the kind's key paths (`blend`), not
// from a kind name. The counts are read from the source text, so a point with a named coordinate, or a key whose
// points are a `const` array, still counts; keys are compared in the order they play, by `at`.
import * as t from "@babel/types";

import { keyPathsOf } from "@uberscene/kit/schema";

import type { SourceIndex } from "../../index";
import { idOf, jsxTags, propAt } from "../fixes";
import type { Diagnostic } from "../index";
import type { Rule } from "./index";

export const morphPointCount: Rule = {
  name: "morph-point-count",
  check: (index: SourceIndex) => {
    const out: Diagnostic[] = [];
    const arrays = constArrays(index.ast);
    for (const tag of jsxTags(index)) {
      const id = idOf(tag);
      const site = id ? index.elements.get(id) : undefined;
      if (!site) continue;
      for (const keyPath of keyPathsOf(site.kind)) {
        if (keyPath.blend !== "points") continue;
        const found = propAt(tag, keyPath.path);
        const list = expressionOf(found?.node);
        if (!t.isArrayExpression(list) || list.start == null || list.end == null) continue;
        const keys = list.elements.map((key) => keyOf(key, arrays));
        // A key whose time is not written as a number leaves the order unknown.
        if (keys.some((k) => k === null)) continue;
        const counted = (keys as Key[]).filter((k) => k.count !== null).sort((a, b) => a.at - b.at);
        for (let i = 1; i < counted.length; i++) {
          const a = counted[i - 1]!,
            b = counted[i]!;
          if (a.count === b.count) continue;
          out.push({
            rule: "morph-point-count",
            severity: "warning",
            message:
              `${keyPath.path}: the keys at ${a.at}s and ${b.at}s have ${a.count} and ${b.count} points, so the shape ` +
              `jumps at ${b.at}s instead of morphing; give both keys the same number of points (repeat a point ` +
              `where one has fewer)`,
            range: [list.start, list.end],
            id,
            prop: keyPath.path,
          });
        }
      }
    }
    return out;
  },
};

interface Key {
  readonly at: number;
  /** How many points its value holds, or null when the text does not say (a call, a spread, a `let`). */
  readonly count: number | null;
}

/** The expression a prop or a property holds. */
function expressionOf(node: t.JSXAttribute | t.ObjectProperty | undefined): t.Node | null | undefined {
  if (!node) return undefined;
  if (t.isObjectProperty(node)) return node.value;
  return t.isJSXExpressionContainer(node.value) ? node.value.expression : undefined;
}

/** A key `{ at, value }` with its time and count; null when it is not one with a number for its time. */
function keyOf(node: t.Node | null, arrays: ReadonlyMap<string, number>): Key | null {
  if (!t.isObjectExpression(node)) return null;
  const at = property(node, "at");
  if (!t.isNumericLiteral(at)) return null;
  const value = property(node, "value");
  return { at: at.value, count: countOf(value, arrays) };
}

function countOf(value: t.Node | undefined, arrays: ReadonlyMap<string, number>): number | null {
  if (t.isArrayExpression(value)) return lengthOf(value);
  if (t.isIdentifier(value)) return arrays.get(value.name) ?? null;
  return null;
}

/** The items an array literal holds, or null when a spread or a hole hides some. */
function lengthOf(array: t.ArrayExpression): number | null {
  return array.elements.every((e) => e !== null && !t.isSpreadElement(e)) ? array.elements.length : null;
}

function property(object: t.ObjectExpression, name: string): t.Node | undefined {
  for (const p of object.properties)
    if (t.isObjectProperty(p) && !p.computed && t.isIdentifier(p.key, { name })) return p.value;
  return undefined;
}

/** Every `const name = [ … ]` in the file with its length; a name declared twice is left out, as it is ambiguous. */
function constArrays(ast: t.File): Map<string, number> {
  const out = new Map<string, number>();
  const twice = new Set<string>();
  t.traverseFast(ast, (node) => {
    if (!t.isVariableDeclaration(node)) return;
    for (const d of node.declarations) {
      if (!t.isIdentifier(d.id)) continue;
      const name = d.id.name;
      const length = node.kind === "const" && t.isArrayExpression(d.init) ? lengthOf(d.init) : null;
      if (out.has(name) || twice.has(name) || length === null) {
        out.delete(name);
        twice.add(name);
      } else out.set(name, length);
    }
  });
  return out;
}

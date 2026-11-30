// A loop generator said which way it played with `mode` ("repeat" or "pingpong") before it took CSS's words,
// `direction` ("normal", "reverse", "alternate", "alternateReverse"). A generator can stand in for a number at any
// path that animates (a rotation, a box axis, an effect's param, a camera's zoom), so the per-prop table of
// `deprecated-props` cannot reach it: this rule reads every object literal inside a vocabulary element's attributes.
import * as t from "@babel/types";

import type { SourceEdit } from "../../edits";
import type { SourceIndex } from "../../index";
import type { Range } from "../../parse";
import { idOf, jsxTags, tagName } from "../fixes";
import type { Diagnostic } from "../index";
import { KIT_TAGS } from "./deprecated";
import type { Rule } from "./index";

/** Each old `mode` and the `direction` it is now. `repeat` was the default, as `normal` is: its fix drops the key. */
const DIRECTION_OF_MODE: Readonly<Record<string, string>> = { repeat: "normal", pingpong: "alternate" };

export const loopDirection: Rule = {
  name: "loop-direction",
  check: (index: SourceIndex) => {
    const out: Diagnostic[] = [];
    for (const tag of jsxTags(index)) {
      if (!KIT_TAGS.has(tagName(tag))) continue;
      const id = idOf(tag);
      for (const attribute of tag.attributes) {
        if (!t.isJSXAttribute(attribute) || !t.isJSXIdentifier(attribute.name)) continue;
        if (!t.isJSXExpressionContainer(attribute.value)) continue;
        const prop = attribute.name.name;
        visit(attribute.value.expression, [prop], (loop, path) => {
          const found = onLoop(index.text, loop, id, prop);
          if (found) out.push({ ...found, ...(id ? { id } : {}), prop: path.join(".") });
        });
      }
    }
    return out;
  },
};

/** Every object literal under `node` with the path it sits at (`transform.rotation`, `effects.0.radius`). */
function visit(
  node: t.Node | null | undefined,
  path: readonly string[],
  found: (object: t.ObjectExpression, path: readonly string[]) => void,
): void {
  if (t.isObjectExpression(node)) {
    found(node, path);
    for (const p of node.properties) {
      if (!t.isObjectProperty(p) || p.computed) continue;
      const key = keyName(p);
      if (key !== undefined) visit(p.value, [...path, key], found);
    }
  } else if (t.isArrayExpression(node)) {
    node.elements.forEach((e, i) => visit(e, [...path, String(i)], found));
  } else if (t.isTSAsExpression(node) || t.isTSSatisfiesExpression(node) || t.isParenthesizedExpression(node)) {
    visit(node.expression, path, found);
  }
}

/** The diagnostic for a loop written with `mode`, with its fix when the value is one of the two old words. */
function onLoop(
  text: string,
  object: t.ObjectExpression,
  id: string,
  prop: string,
): Pick<Diagnostic, "rule" | "severity" | "message" | "range" | "fix"> | undefined {
  const type = propertyOf(object, "type");
  if (!type || !t.isStringLiteral(type.value) || type.value.value !== "loop") return undefined;
  const mode = propertyOf(object, "mode");
  if (!mode) return undefined;
  const range: Range = [mode.start as number, mode.end as number];
  const word = t.isStringLiteral(mode.value) ? mode.value.value : undefined;
  const now = word === undefined ? undefined : DIRECTION_OF_MODE[word];
  const said =
    now === undefined
      ? 'write `direction`: "normal", "reverse", "alternate" or "alternateReverse"'
      : now === "normal"
        ? `"${word}" is the default direction, "normal": leave it out`
        : `write direction: "${now}"`;
  const message = `a loop's \`mode\` is now \`direction\`; ${said}`;
  // With a `direction` written already, which of the two the file meant is not certain.
  const fix = now === undefined || propertyOf(object, "direction") ? null : edits(text, object, mode, now, id, prop);
  return { rule: "loop-direction", severity: "error", message, range, ...(fix ? { fix } : {}) };
}

/** `mode: "pingpong"` respelled `direction: "alternate"`; `mode: "repeat"` taken out, with its comma. */
function edits(
  text: string,
  object: t.ObjectExpression,
  mode: t.ObjectProperty,
  now: string,
  id: string,
  prop: string,
): SourceEdit[] {
  const start = mode.start as number;
  const end = mode.end as number;
  if (now !== "normal") {
    const quote = text[mode.value.start as number] === "'" ? "'" : '"';
    return [{ kind: "prop", id, prop, range: [start, end], text: `direction: ${quote}${now}${quote}` }];
  }
  const at = object.properties.indexOf(mode);
  const next = object.properties[at + 1];
  const before = object.properties[at - 1];
  // Up to the next key, so the comma and the space or line break after it go too; the last key takes the comma before.
  const range: Range = next ? [start, next.start as number] : before ? [before.end as number, end] : [start, end];
  return [{ kind: "prop", id, prop, range, text: "" }];
}

function propertyOf(object: t.ObjectExpression, key: string): t.ObjectProperty | undefined {
  return object.properties.find(
    (p): p is t.ObjectProperty => t.isObjectProperty(p) && !p.computed && keyName(p) === key,
  );
}

function keyName(p: t.ObjectProperty): string | undefined {
  if (t.isIdentifier(p.key)) return p.key.name;
  if (t.isStringLiteral(p.key)) return p.key.value;
  if (t.isNumericLiteral(p.key)) return String(p.key.value);
  return undefined;
}

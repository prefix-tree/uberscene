// A `.map` the file writes in its own JSX over a list it declares at the top as `const LIST = [ … ] as const`: each
// entry makes one element, with an id read from a literal field of the entry. The source index expands such a map into
// one site per entry, so the editor addresses each element by its id; an edit writes into the entry, or unrolls the map.
import type { NodePath } from "@babel/traverse";
import * as t from "@babel/types";

import type { Json } from "../patches/types";
import { literalOf } from "./index";
import { type Range, rangeOf } from "./parse";

/** How a vocabulary element written once in a `.map` stands for one entry of the list. */
export interface RepeatSite {
  /** The list's name: `THUMBS` in `const THUMBS = [ … ] as const`. */
  readonly list: string;
  /** Which entry of the list this element is made from. */
  readonly index: number;
  /** How many entries the list has. */
  readonly count: number;
  /** The callback's parameter that names the entry (`t` in `THUMBS.map((t) => …)`). */
  readonly param: string;
  /** The callback's parameter that names the entry's index, when it writes one. */
  readonly indexParam?: string;
  /** The entry's object literal. */
  readonly entryRange: Range;
  /** The `{LIST.map(…)}` that makes it, braces included: what an unroll replaces. */
  readonly mapRange: Range;
  /** The JSX the callback returns: the element written once for every entry. */
  readonly bodyRange: Range;
  /** The list's declaration, the whole statement. */
  readonly declarationRange: Range;
}

/** A list declared at the top of the file, as the index reads it. */
interface ListDecl {
  readonly name: string;
  readonly statement: t.Statement;
  readonly exported: boolean;
  /** The entries' object literals and their values; empty when `problem` says why the list does not qualify. */
  readonly entries: readonly t.ObjectExpression[];
  readonly values: readonly Readonly<Record<string, Json>>[];
  /** Why a `.map` over it does not make addressable elements, as a clause after its name. */
  readonly problem?: string;
}

/** What the index knows of one accepted `.map`. */
export interface MapInfo {
  readonly list: ListDecl;
  readonly param: string;
  readonly indexParam?: string;
  readonly call: t.CallExpression;
  readonly callback: t.ArrowFunctionExpression | t.FunctionExpression;
  readonly body: t.JSXElement;
  readonly container: t.JSXExpressionContainer;
  /**
   * The fields an edit may write into the entry: each read once in the element written once, as `field`, while the
   * entry is read no other way (passed whole, spread, read by a computed key) and the list nowhere else in the file. A
   * second read would change with the write, and the edit asked for one prop.
   */
  readonly writable: ReadonlySet<string>;
}

/** Said after every reason a `.map` is refused: what the lint accepts. */
export const ACCEPTED_MAP =
  "a .map over a list declared at the top of the file as `const LIST = [ … ] as const`, with literal entries, and the id read from a string or number field of each entry (`id={item.id}`), gives each element an id the editor can address";

/** Every `const NAME = …` at the top of the file, with what keeps it from being a list a `.map` may expand. */
export function topLevelLists(program: t.Program): Map<string, ListDecl> {
  const out = new Map<string, ListDecl>();
  for (const statement of program.body) {
    const exported = t.isExportNamedDeclaration(statement);
    const decl = exported ? statement.declaration : statement;
    if (!t.isVariableDeclaration(decl)) continue;
    for (const d of decl.declarations) {
      if (!t.isIdentifier(d.id)) continue;
      const name = d.id.name;
      const refuse = (problem: string) =>
        out.set(name, { name, statement, exported, entries: [], values: [], problem });
      if (decl.kind !== "const") {
        refuse(`is not declared with const`);
        continue;
      }
      if (decl.declarations.length > 1) {
        refuse("is declared beside other names; give it a `const` of its own");
        continue;
      }
      const init = d.init;
      const asConst =
        t.isTSAsExpression(init) &&
        t.isTSTypeReference(init.typeAnnotation) &&
        t.isIdentifier(init.typeAnnotation.typeName, { name: "const" });
      if (!asConst) {
        refuse("is not written `as const`");
        continue;
      }
      const array = (init as t.TSAsExpression).expression;
      if (!t.isArrayExpression(array)) {
        refuse("is not an array literal");
        continue;
      }
      const entries: t.ObjectExpression[] = [];
      const values: Record<string, Json>[] = [];
      let problem: string | undefined;
      array.elements.forEach((el, i) => {
        if (problem) return;
        if (!t.isObjectExpression(el)) {
          problem = `has an entry (${i + 1}) that is not an object literal`;
          return;
        }
        for (const p of el.properties) {
          const value = t.isObjectProperty(p) ? p.value : null;
          if (!t.isObjectProperty(p) || p.computed || !literalOf(value).ok) {
            const key = t.isObjectProperty(p) && t.isIdentifier(p.key) ? p.key.name : null;
            problem = `has an entry (${i + 1}) whose ${key ? `"${key}"` : "property"} is not a literal value`;
            return;
          }
        }
        entries.push(el);
        values.push(literalOf(el).value as Record<string, Json>);
      });
      if (problem) refuse(problem);
      else out.set(name, { name, statement, exported, entries, values });
    }
  }
  return out;
}

/** The `.map` call a function is the callback of, or null when it is not one. */
export function mapCallOf(fn: NodePath<t.Function>): NodePath<t.CallExpression> | null {
  const parent = fn.parentPath;
  if (!parent?.isCallExpression()) return null;
  const callee = parent.node.callee;
  if (parent.node.arguments[0] !== fn.node) return null;
  if (!t.isMemberExpression(callee) || callee.computed || !t.isIdentifier(callee.property, { name: "map" }))
    return null;
  return parent;
}

/**
 * Whether the `.map` a callback belongs to makes addressable elements: over a top-level `as const` list of literal
 * entries, written straight in the JSX of the default export, with one parameter for the entry. The reason when not.
 */
export function analyzeMap(
  call: NodePath<t.CallExpression>,
  lists: ReadonlyMap<string, ListDecl>,
  inDefaultExport: boolean,
): { ok: true; info: MapInfo } | { ok: false; reason: string; outside?: true } {
  // A `.map` in a helper makes generated elements, whose ids come from the helper's call: not this rule's business.
  if (!inDefaultExport)
    return { ok: false, reason: "its id is made in a .map outside the JSX of the default export", outside: true };
  const callee = call.node.callee as t.MemberExpression;
  const callback = call.node.arguments[0] as t.ArrowFunctionExpression | t.FunctionExpression;
  const object = callee.object;
  if (!t.isIdentifier(object))
    return { ok: false, reason: "its id is made in a .map over an expression, not over a list the file names" };
  const list = lists.get(object.name);
  const binding = call.scope.getBinding(object.name);
  const topLevel = binding?.scope.path.isProgram() === true;
  if (!list || !topLevel)
    return {
      ok: false,
      reason: `its id is made in a .map over ${object.name}, which is not declared at the top of this file`,
    };
  if (list.problem) return { ok: false, reason: `its id is made in a .map over ${object.name}, which ${list.problem}` };
  const [param, indexParam, ...rest] = callback.params;
  if (!t.isIdentifier(param) || (indexParam !== undefined && !t.isIdentifier(indexParam)) || rest.length > 0)
    return {
      ok: false,
      reason: `the .map over ${object.name} must name its entry with one parameter, as \`(item) => …\` or \`(item, i) => …\``,
    };
  const body = t.isArrowFunctionExpression(callback) && !t.isBlockStatement(callback.body) ? callback.body : null;
  if (!t.isJSXElement(body))
    return {
      ok: false,
      reason: `the .map over ${object.name} must return one element as an arrow's body, as \`(item) => <Clip … />\``,
    };
  const container = call.parentPath;
  if (!container?.isJSXExpressionContainer() || !container.parentPath?.isJSXElement())
    return {
      ok: false,
      reason: `the .map over ${object.name} must be written straight in the JSX, as {${object.name}.map(…)}`,
    };
  return {
    ok: true,
    info: {
      list,
      param: param.name,
      ...(t.isIdentifier(indexParam) ? { indexParam: indexParam.name } : {}),
      call: call.node,
      callback,
      body,
      container: container.node,
      writable: writableFields(call, param, (binding?.referencePaths.length ?? 0) === 1),
    },
  };
}

/** The fields read exactly once in the callback, by `entry.field`, when the entry and the list are read no other way. */
function writableFields(call: NodePath<t.CallExpression>, param: t.Identifier, listOnlyHere: boolean): Set<string> {
  const out = new Set<string>();
  if (!listOnlyHere) return out;
  const reads = new Map<string, number>();
  let opaque = false;
  (call.get("arguments.0") as NodePath).traverse({
    JSXAttribute(p) {
      // The key tells React the entries apart; it is not written out, so it reads nothing an edit could change.
      if (t.isJSXIdentifier(p.node.name, { name: "key" })) p.skip();
    },
    Identifier(p) {
      if (!p.isReferencedIdentifier() || p.scope.getBinding(p.node.name)?.identifier !== param) return;
      const field = entryField(p.parent, param.name);
      if (field === null || (p.parent as t.MemberExpression).object !== p.node) opaque = true;
      else reads.set(field, (reads.get(field) ?? 0) + 1);
    },
  });
  if (opaque) return out;
  for (const [field, n] of reads) if (n === 1) out.add(field);
  return out;
}

/** The field a plain read of the entry names: `t.at`, `t["at"]`; null for anything else. */
export function entryField(node: t.Node | null | undefined, param: string): string | null {
  if (!t.isMemberExpression(node) || !t.isIdentifier(node.object, { name: param })) return null;
  if (!node.computed && t.isIdentifier(node.property)) return node.property.name;
  if (node.computed && t.isStringLiteral(node.property)) return node.property.value;
  return null;
}

/**
 * The id an element in the map gets for each entry, or why it gets none. The id is a literal, a plain read of a field
 * (`t.id`), or a template literal whose every hole is one (`` `thumb-${t.key}` ``), and each field it reads is a string
 * or a number in every entry.
 */
export function idsOf(
  expr: t.Node | null | undefined,
  info: MapInfo,
): { ok: true; ids: string[] } | { ok: false; reason: string } {
  const { param, indexParam, list } = info;
  const lit = literalOf(expr);
  if (lit.ok && typeof lit.value === "string") return { ok: true, ids: list.values.map(() => lit.value as string) };
  const parts: string[] = [];
  const fields: string[] = [];
  const refuse = (): { ok: false; reason: string } => {
    let readsIndex = false;
    if (expr && indexParam)
      t.traverseFast(expr, (n) => {
        if (t.isIdentifier(n, { name: indexParam })) readsIndex = true;
      });
    return {
      ok: false,
      reason: readsIndex
        ? `its id reads the index \`${indexParam}\`, which changes when the list does`
        : `its id is not built from fields of the entry, as \`id={${param}.id}\` or \`id={\`clip-\${${param}.key}\`}\``,
    };
  };
  if (t.isTemplateLiteral(expr)) {
    for (const [i, q] of expr.quasis.entries()) {
      parts.push(q.value.cooked ?? "");
      const hole = expr.expressions[i];
      if (hole === undefined) continue;
      const field = entryField(hole, param);
      if (field === null) return refuse();
      parts.push(`\u0000${fields.length}`);
      fields.push(field);
    }
  } else {
    const field = entryField(expr, param);
    if (field === null) return refuse();
    parts.push(`\u0000${fields.length}`);
    fields.push(field);
  }
  const ids: string[] = [];
  for (const [k, entry] of list.values.entries()) {
    let id = "";
    for (const part of parts) {
      if (!part.startsWith("\u0000")) {
        id += part;
        continue;
      }
      const field = fields[Number(part.slice(1))] as string;
      if (!Object.hasOwn(entry, field))
        return {
          ok: false,
          reason: `its id reads \`${param}.${field}\`, which entry ${k + 1} of ${list.name} does not have`,
        };
      const value = entry[field];
      if (typeof value !== "string" && typeof value !== "number")
        return { ok: false, reason: `its id reads \`${param}.${field}\`, which is not a string or a number` };
      id += String(value);
    }
    ids.push(id);
  }
  return { ok: true, ids };
}

/**
 * A value as the entry gives it: the entry and its fields, the index, and literals of those, as JavaScript reads
 * them; not ok for anything that reads other code.
 */
export function evalWith(
  node: t.Node | null | undefined,
  env: { readonly param: string; readonly indexParam?: string; readonly entry: Json; readonly index: number },
): { ok: boolean; value: Json | undefined } {
  const fail = { ok: false, value: undefined };
  if (!node) return fail;
  if (t.isIdentifier(node)) {
    if (node.name === env.param) return { ok: true, value: env.entry };
    if (env.indexParam !== undefined && node.name === env.indexParam) return { ok: true, value: env.index };
    return fail;
  }
  if (t.isMemberExpression(node)) {
    const object = evalWith(node.object, env);
    if (!object.ok || object.value === null || typeof object.value !== "object") return fail;
    const key =
      !node.computed && t.isIdentifier(node.property) ? node.property.name : evalWith(node.property, env).value;
    if (typeof key !== "string" && typeof key !== "number") return fail;
    if (!Object.hasOwn(object.value, key)) return fail;
    return { ok: true, value: (object.value as Record<string, Json>)[key] as Json };
  }
  if (t.isTemplateLiteral(node)) {
    let out = "";
    for (const [i, q] of node.quasis.entries()) {
      out += q.value.cooked ?? "";
      const hole = node.expressions[i];
      if (hole === undefined) continue;
      const v = evalWith(hole, env);
      if (!v.ok || (typeof v.value !== "string" && typeof v.value !== "number")) return fail;
      out += String(v.value);
    }
    return { ok: true, value: out };
  }
  if (t.isTSAsExpression(node) || t.isTSSatisfiesExpression(node) || t.isParenthesizedExpression(node))
    return evalWith(node.expression, env);
  if (t.isArrayExpression(node)) {
    const out: Json[] = [];
    for (const el of node.elements) {
      const r = evalWith(el as t.Node | null, env);
      if (!r.ok) return fail;
      out.push(r.value as Json);
    }
    return { ok: true, value: out };
  }
  if (t.isObjectExpression(node)) {
    const out: Record<string, Json> = {};
    for (const p of node.properties) {
      if (!t.isObjectProperty(p) || p.computed) return fail;
      const key = t.isIdentifier(p.key) ? p.key.name : t.isStringLiteral(p.key) ? p.key.value : null;
      if (key === null) return fail;
      const r = evalWith(p.value, env);
      if (!r.ok) return fail;
      out[key] = r.value as Json;
    }
    return { ok: true, value: out };
  }
  return literalOf(node);
}

/** The range of the property `field` holds in an entry's object literal: its value. */
export function fieldRange(entry: t.ObjectExpression, field: string): Range | null {
  for (const p of entry.properties) {
    if (!t.isObjectProperty(p) || p.computed) continue;
    const key = t.isIdentifier(p.key) ? p.key.name : t.isStringLiteral(p.key) ? p.key.value : null;
    if (key === field) return rangeOf(p.value);
  }
  return null;
}

/** The repeat record of entry `index` of an accepted map. */
export function repeatSite(info: MapInfo, index: number): RepeatSite {
  return {
    list: info.list.name,
    index,
    count: info.list.entries.length,
    param: info.param,
    ...(info.indexParam !== undefined ? { indexParam: info.indexParam } : {}),
    entryRange: rangeOf(info.list.entries[index] as t.ObjectExpression),
    mapRange: rangeOf(info.container),
    bodyRange: rangeOf(info.body),
    declarationRange: rangeOf(info.list.statement),
  };
}

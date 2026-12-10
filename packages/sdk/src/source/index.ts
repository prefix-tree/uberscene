import traverseModule, { type NodePath } from "@babel/traverse";
import * as t from "@babel/types";

import {
  COMPONENT_NAMES,
  defaultIdOf,
  ELEMENTS,
  ENGINE_LAYERS,
  type Kind,
  MAIN_TRACK_ID,
  onMainTrack,
} from "@uberscene/kit/schema";

import type { Json } from "../patches/types";
import { INTERIOR_PREFIX } from "../resolve/tree";
import { parseSource, type Range, rangeOf } from "./parse";
import {
  analyzeMap,
  entryField,
  evalWith,
  fieldRange,
  idsOf,
  type MapInfo,
  mapCallOf,
  type RepeatSite,
  repeatSite,
  topLevelLists,
} from "./repeat";

export type { RepeatSite } from "./repeat";

// @babel/traverse ships a CommonJS default that bundlers surface differently.
const traverse = ((traverseModule as unknown as { default?: typeof traverseModule }).default ??
  traverseModule) as typeof traverseModule;

const KIND_BY_NAME: ReadonlyMap<string, Kind> = new Map(
  [...Object.entries(ELEMENTS), ...Object.entries(ENGINE_LAYERS)].map(([name, c]) => [name, c.kind]),
);

export interface PropSite {
  readonly name: string;
  /** The whole attribute, including the name. */
  readonly range: Range;
  /** The value token: the string literal, or the expression inside `{}`. Null for a bare attribute. */
  readonly valueRange: Range | null;
  /** The value when it is a literal (or a bare attribute, which is `true`). */
  readonly literal: Json | undefined;
  readonly isExpression: boolean;
  /** The `schema` key this prop reads, when the expression is a plain reference to one of the file's props. */
  readonly binding?: string;
  /**
   * A `style` written as an object literal with some keys that are not literals (`{ font: brand, size: 64 }`): each of
   * its keys, so only those keys lock (`style.font`) and the rest stay editable.
   */
  readonly entries?: readonly PropEntry[];
  /**
   * On an element a `.map` makes: the field of the entry this prop is a plain read of (`in={t.at}` reads `at`). Its
   * `literal` is then that entry's value and its `valueRange` the value in the entry, where an edit writes.
   */
  readonly entryField?: string;
}

/** One key of an object literal prop. */
export interface PropEntry {
  readonly key: string;
  /** The whole property, key and value. */
  readonly range: Range;
  readonly valueRange: Range;
  readonly literal: Json | undefined;
  readonly isExpression: boolean;
  /** The `schema` key this value reads, as `PropSite.binding`. */
  readonly binding?: string;
}

/** Props whose object literal locks key by key: a title's or captions' look, where a declared font is an identifier. */
const KEYED_PROPS: ReadonlySet<string> = new Set(["style"]);

/** The one component inside a Layer: its props are the Layer's handles, its body is opaque. */
interface InteriorSite {
  readonly component: string;
  readonly range: Range;
  readonly openingTag: Range;
  readonly props: ReadonlyMap<string, PropSite>;
  readonly lockedProps: readonly string[];
  readonly boundProps: Readonly<Record<string, string>>;
}

export interface ElementSite {
  readonly generated: false;
  readonly id: string;
  readonly kind: Kind;
  readonly name: string;
  readonly range: Range;
  readonly openingTag: Range;
  readonly closingTag: Range | null;
  /** Between the opening and closing tags; null when self-closing. */
  readonly childrenRange: Range | null;
  /**
   * The text its children make, read as JSX reads it (lines joined, indentation dropped), when they are only text and
   * string literals; undefined otherwise. A save that would write this same text back leaves the file as it is.
   */
  readonly text?: string;
  readonly props: ReadonlyMap<string, PropSite>;
  readonly parent: string | null;
  readonly siblingIndex: number;
  /** Expression props with no binding: the editor cannot write them without baking. */
  readonly lockedProps: readonly string[];
  /** Prop → schema key for props that reference the file's props; edits to them rewrite `defaults`. */
  readonly boundProps: Readonly<Record<string, string>>;
  readonly indent: string;
  /** Set on a Layer whose interior is exactly one component element; its props also appear on the Layer as `interior.<name>`. */
  readonly interior?: InteriorSite;
  /**
   * The main track of a file that writes its clips straight in the composition. No `<Track>` stands for it: the range
   * runs from the first of those clips to the last, and the tags are empty. `wrapMainTrack` writes the tag.
   */
  readonly implicit?: true;
  /**
   * Set on an element a `.map` over a top-level `as const` list makes, one site per entry. Its tags and ranges are the
   * element written once in the map; `id`, `parent`, `siblingIndex`, `text` and the props that read the entry are this
   * entry's. Its props lock nothing: an edit writes into the entry, or unrolls the map first.
   */
  readonly repeat?: RepeatSite;
}

export interface HelperCallSite {
  readonly helper: string;
  /** The helper's nth use in the file, in source order; matches `CollectedNode.origin.callIndex`. */
  readonly callIndex: number;
  readonly range: Range;
  readonly parent: string | null;
  readonly siblingIndex: number;
  readonly indent: string;
  /** Set on a call written once in a `.map` over a top-level `as const` list: one site per entry. */
  readonly repeat?: RepeatSite;
}

export interface HelperSite {
  readonly name: string;
  readonly range: Range;
  readonly pure: boolean;
  readonly hooks: readonly string[];
  /** Whether its JSX names vocabulary elements: such a helper is expanded by the resolver, not mounted by React. */
  readonly producesElements: boolean;
}

export interface SourceIndex {
  readonly text: string;
  readonly ast: t.File;
  readonly elements: ReadonlyMap<string, ElementSite>;
  readonly calls: readonly HelperCallSite[];
  readonly helpers: ReadonlyMap<string, HelperSite>;
  /** The `export const defaults = {...}` object literal. */
  readonly defaults: { readonly range: Range; readonly props: ReadonlyMap<string, PropSite> } | null;
  readonly hasSchema: boolean;
  readonly hasDefaultExport: boolean;
  readonly compositionId: string | null;
  /**
   * Vocabulary elements without a literal id, for the lint. One a `.map` in the default export makes, other than an
   * accepted one, is a warning (`repeat`): the reason says what keeps it from being one.
   */
  readonly anonymous: readonly {
    readonly kind: string;
    readonly range: Range;
    readonly reason: string;
    readonly repeat?: true;
  }[];
  /** Every vocabulary element's literal `id` attribute, in source order, duplicates included. */
  readonly idSites: readonly { readonly id: string; readonly range: Range }[];
  /** HTML (`<div>`, `<span>`…) placed straight in a `<Track>` or `<Composition>`, where nothing draws it. */
  readonly strays: readonly { readonly name: string; readonly range: Range; readonly parent: string }[];
  /** Vocabulary elements whose id is an expression (`id={id}` in a helper, `` id={`dot-${i}`} `` in a loop): the JSX that makes them, with the id's source text. */
  readonly dynamic: readonly { readonly kind: string; readonly range: Range; readonly idText: string }[];
}

/**
 * Index every vocabulary JSX element with a literal id so patches can be
 * written back as text edits. Elements inside helper functions are indexed
 * too; whether they are literal or generated at runtime is decided by
 * `collect`, which sees how often the helper is used.
 */
export function buildSourceIndex(text: string): SourceIndex {
  const { ast } = parseSource(text);
  const elements = new Map<string, ElementSite>();
  const calls: HelperCallSite[] = [];
  const helpers = new Map<string, HelperSite>();
  const anonymous: { kind: string; range: Range; reason: string; repeat?: true }[] = [];
  const dynamic: { kind: string; range: Range; idText: string }[] = [];
  const idSites: { id: string; range: Range }[] = [];
  const strays: { name: string; range: Range; parent: string }[] = [];
  let defaults: SourceIndex["defaults"] = null;
  let hasSchema = false;
  let hasDefaultExport = false;
  let compositionId: string | null = null;

  // How the default export names the file's props: `({ a, b: local })` or `(props)` with `props.a`.
  let schemaFn: t.Node | null = null;
  const paramKeys = new Map<string, string>();
  let propsName: string | null = null;
  for (const node of ast.program.body) {
    if (!t.isExportDefaultDeclaration(node)) continue;
    const decl = node.declaration;
    const fn =
      t.isFunctionDeclaration(decl) || t.isArrowFunctionExpression(decl) || t.isFunctionExpression(decl) ? decl : null;
    if (!fn) continue;
    schemaFn = fn;
    const param = fn.params[0];
    if (t.isIdentifier(param)) propsName = param.name;
    else if (t.isObjectPattern(param)) {
      for (const p of param.properties) {
        if (!t.isObjectProperty(p) || !t.isIdentifier(p.key)) continue;
        const local = t.isIdentifier(p.value)
          ? p.value
          : t.isAssignmentPattern(p.value) && t.isIdentifier(p.value.left)
            ? p.value.left
            : null;
        if (local) paramKeys.set(local.name, p.key.name);
      }
    }
  }
  const bindingOf = (expr: t.Node | null | undefined): string | null => {
    if (t.isIdentifier(expr)) return paramKeys.get(expr.name) ?? null;
    if (
      t.isMemberExpression(expr) &&
      !expr.computed &&
      t.isIdentifier(expr.object) &&
      expr.object.name === propsName &&
      t.isIdentifier(expr.property)
    )
      return expr.property.name;
    return null;
  };

  const helperNames = new Set<string>();
  // Components the file imports from its own modules (`./blocks/hundred-cells`): placed alone in a Layer, their props
  // are the Layer's handles, as a component declared in the file is.
  const localComponents = new Set<string>();
  for (const node of ast.program.body) {
    if (t.isImportDeclaration(node) && node.source.value.startsWith("."))
      for (const s of node.specifiers) if (/^[A-Z]/.test(s.local.name)) localComponents.add(s.local.name);
    if (t.isFunctionDeclaration(node) && node.id) helperNames.add(node.id.name);
    if (t.isVariableDeclaration(node)) {
      for (const d of node.declarations) {
        if (t.isIdentifier(d.id) && (t.isArrowFunctionExpression(d.init) || t.isFunctionExpression(d.init)))
          helperNames.add(d.id.name);
      }
    }
  }

  // The lists a `.map` may expand, and what each `.map` met in the JSX is, by its call.
  const lists = topLevelLists(ast.program);
  const maps = new Map<t.Node, ReturnType<typeof analyzeMap>>();
  /** The `.map` whose callback this JSX is the nearest function of, analyzed; null when it sits in no `.map`. */
  const mapAround = (path: NodePath): ReturnType<typeof analyzeMap> | null => {
    const fn = path.getFunctionParent();
    const call = fn ? mapCallOf(fn) : null;
    if (!call) return null;
    let found = maps.get(call.node);
    if (!found) {
      found = analyzeMap(call, lists, schemaFn !== null && call.getFunctionParent()?.node === schemaFn);
      maps.set(call.node, found);
    }
    return found;
  };
  /** How many elements a JSX child stands for among its siblings: an accepted `.map` one per entry. */
  const childCount = (child: t.Node, at: NodePath): number => {
    if (t.isJSXElement(child)) return 1;
    if (!t.isJSXExpressionContainer(child) || !t.isCallExpression(child.expression)) return 0;
    const fn = child.expression.arguments[0];
    if (!t.isArrowFunctionExpression(fn) || !t.isJSXElement(fn.body)) return 0;
    const result = maps.get(child.expression);
    if (result) return result.ok ? result.info.list.entries.length : 0;
    // Not met yet (it stands after this element): analyzed from a path inside it.
    const inner = at.parentPath?.get("children");
    const container = Array.isArray(inner) ? inner.find((p) => p.node === child) : undefined;
    const body = container?.get("expression.arguments.0.body");
    const analyzed = body && !Array.isArray(body) ? mapAround(body) : null;
    return analyzed?.ok ? analyzed.info.list.entries.length : 0;
  };
  /** The place among its siblings of the element at `path`, counting each accepted `.map` as its entries. */
  const siblingIndexOf = (path: NodePath): number => {
    const parent = path.parentPath?.node;
    if (!parent || !(t.isJSXElement(parent) || t.isJSXFragment(parent))) return 0;
    let i = 0;
    for (const child of parent.children) {
      if (child === path.node) return i;
      i += childCount(child, path);
    }
    return i;
  };
  // Calls with the key that orders them as the resolver meets them: a call in an accepted `.map` once per entry.
  const callOrder = new Map<HelperCallSite, readonly [number, number, number]>();

  traverse(ast, {
    ExportNamedDeclaration(path) {
      const decl = path.node.declaration;
      if (!t.isVariableDeclaration(decl)) return;
      for (const d of decl.declarations) {
        if (!t.isIdentifier(d.id)) continue;
        if (d.id.name === "schema") hasSchema = true;
        if (d.id.name === "defaults" && t.isObjectExpression(d.init)) {
          const props = new Map<string, PropSite>();
          for (const p of d.init.properties) {
            if (!t.isObjectProperty(p)) continue;
            const key = t.isIdentifier(p.key) ? p.key.name : t.isStringLiteral(p.key) ? p.key.value : null;
            if (key === null) continue;
            const lit = literalOf(p.value);
            props.set(key, {
              name: key,
              range: rangeOf(p),
              valueRange: rangeOf(p.value),
              literal: lit.value,
              isExpression: !lit.ok,
            });
          }
          defaults = { range: rangeOf(d.init), props };
        }
      }
    },
    ExportDefaultDeclaration() {
      hasDefaultExport = true;
    },
    FunctionDeclaration(path) {
      if (!path.node.id || path.parentPath.isExportDefaultDeclaration()) return;
      const hooks = hookCalls(path.node);
      helpers.set(path.node.id.name, {
        name: path.node.id.name,
        range: rangeOf(path.node),
        pure: hooks.length === 0,
        hooks,
        producesElements: namesElements(path.node),
      });
    },
    VariableDeclarator(path) {
      const init = path.node.init;
      if (!t.isIdentifier(path.node.id) || !(t.isArrowFunctionExpression(init) || t.isFunctionExpression(init))) return;
      if (!helperNames.has(path.node.id.name)) return;
      const hooks = hookCalls(init);
      helpers.set(path.node.id.name, {
        name: path.node.id.name,
        range: rangeOf(path.node),
        pure: hooks.length === 0,
        hooks,
        producesElements: namesElements(init),
      });
    },
    JSXElement(path) {
      const opening = path.node.openingElement;
      const name = jsxName(opening.name);
      if (name === null) return;
      if (/^[a-z]/.test(name)) {
        const host = nearestElement(path);
        if (host === "Track" || host === "Composition" || host === "Camera" || host === "Slides" || host === "Slide")
          strays.push({ name, range: rangeOf(path.node), parent: host });
        return;
      }
      const map = mapAround(path);
      const accepted = map?.ok ? map.info : null;
      const parent = enclosingElementId(path);
      const siblingIndex = siblingIndexOf(path);
      const indent = indentOf(text, path.node.start ?? 0);
      // A helper of the file's own, or one of the kit's ready-made components (a helper the file imports).
      if ((helperNames.has(name) || COMPONENT_NAMES.has(name)) && !KIND_BY_NAME.has(name)) {
        const start = path.node.start ?? 0;
        if (accepted) {
          // Called once per entry: one site each, in the order the resolver calls them.
          const mapStart = accepted.container.start ?? 0;
          const root = path.node === accepted.body;
          accepted.list.entries.forEach((_, k) => {
            const env = envOf(accepted, k);
            const site: HelperCallSite = {
              helper: name,
              callIndex: -1,
              range: rangeOf(path.node),
              parent: enclosingElementId(path, env),
              siblingIndex: root
                ? siblingIndexOf(path.parentPath.parentPath?.parentPath as NodePath) + k
                : siblingIndex,
              indent,
              repeat: repeatSite(accepted, k),
            };
            calls.push(site);
            callOrder.set(site, [mapStart, k, start]);
          });
          return;
        }
        const site: HelperCallSite = {
          helper: name,
          callIndex: -1,
          range: rangeOf(path.node),
          parent,
          siblingIndex,
          indent,
        };
        calls.push(site);
        callOrder.set(site, [start, 0, 0]);
        return;
      }
      const kind = KIND_BY_NAME.get(name);
      if (!kind) return;
      if (accepted) {
        indexRepeated(path as NodePath<t.JSXElement>, kind, name, accepted);
        return;
      }
      const inSchemaFn = schemaFn !== null && path.getFunctionParent()?.node === schemaFn;
      const { props, locked, bound } = attributesOf(opening, inSchemaFn);
      const idSite = props.get("id");
      // The composition is indexed as "composition" whatever id it is written with, as collect names it.
      // A kind a composition has one of (the slides) is indexed by its own id when the file writes none.
      const id =
        kind === "composition"
          ? "composition"
          : typeof idSite?.literal === "string"
            ? idSite.literal
            : idSite
              ? null
              : (defaultIdOf(kind) ?? null);
      if (id === null) {
        if (idSite?.isExpression && idSite.valueRange)
          dynamic.push({
            kind,
            range: rangeOf(path.node),
            idText: text.slice(idSite.valueRange[0], idSite.valueRange[1]),
          });
        // Inside a helper, `id={id}` is the generated-element pattern: ids come from the call site. A `.map` in the
        // default export is not a helper: its elements are the file's own, and only an accepted one gives them ids.
        const fn = path.getFunctionParent();
        const inHelper = Boolean(
          fn && !fn.isExportDefaultDeclaration() && !fn.parentPath?.isExportDefaultDeclaration(),
        );
        const inDefaultMap = map !== null && !map.ok && map.outside !== true;
        if (inDefaultMap && idSite?.isExpression)
          anonymous.push({ kind, range: rangeOf(path.node), reason: (map as { reason: string }).reason, repeat: true });
        else if (!(inHelper && idSite?.isExpression) || inDefaultMap) {
          anonymous.push({
            kind,
            range: rangeOf(path.node),
            reason: idSite ? "id must be a string literal" : "missing id",
          });
        }
        return;
      }
      if (kind === "composition") compositionId = id;
      if (idSite) idSites.push({ id, range: idSite.range });
      const closing = path.node.closingElement;
      const childrenRange: Range | null = closing ? [opening.end ?? 0, closing.start ?? 0] : null;
      const interior = name === "Layer" ? interiorOf(path.node, inSchemaFn) : null;
      if (interior) {
        for (const prop of interior.lockedProps) locked.push(`${INTERIOR_PREFIX}${prop}`);
        for (const [prop, key] of Object.entries(interior.boundProps)) bound[`${INTERIOR_PREFIX}${prop}`] = key;
      }
      const childText = literalText(path.node);
      elements.set(id, {
        generated: false,
        id,
        kind,
        name,
        range: rangeOf(path.node),
        openingTag: rangeOf(opening),
        closingTag: closing ? rangeOf(closing) : null,
        childrenRange,
        ...(childText !== undefined ? { text: childText } : {}),
        props,
        parent,
        siblingIndex,
        lockedProps: locked,
        boundProps: bound,
        indent,
        ...(interior ? { interior } : {}),
      });
    },
  });

  /** A tag's attributes as prop sites, with schema bindings resolved when the tag sits in the default export. */
  function attributesOf(
    opening: t.JSXOpeningElement,
    inSchemaFn: boolean,
  ): { props: Map<string, PropSite>; locked: string[]; bound: Record<string, string> } {
    const props = new Map<string, PropSite>();
    const locked: string[] = [];
    const bound: Record<string, string> = {};
    for (const attr of opening.attributes) {
      if (!t.isJSXAttribute(attr) || !t.isJSXIdentifier(attr.name)) continue;
      let site = propSite(attr);
      const binding =
        inSchemaFn && site.isExpression && t.isJSXExpressionContainer(attr.value)
          ? bindingOf(attr.value.expression)
          : null;
      if (binding !== null) {
        site = { ...site, binding };
        bound[site.name] = binding;
      }
      if (site.entries && t.isJSXExpressionContainer(attr.value) && t.isObjectExpression(attr.value.expression)) {
        // A key that reads one of the file's props is bound, as a whole prop would be; any other expression locks.
        const values = attr.value.expression.properties.map((p) => (p as t.ObjectProperty).value);
        const entries = site.entries.map((e, i) => {
          const key = e.isExpression && inSchemaFn ? bindingOf(values[i] as t.Node) : null;
          if (key === null) return e;
          bound[`${site.name}.${e.key}`] = key;
          return { ...e, binding: key };
        });
        site = { ...site, entries };
      }
      props.set(site.name, site);
      if (site.isExpression && binding === null) {
        if (site.entries)
          for (const e of site.entries)
            if (e.isExpression && e.binding === undefined) locked.push(`${site.name}.${e.key}`);
        if (!site.entries) locked.push(site.name);
      }
    }
    return { props, locked, bound };
  }

  /** The Layer's handles: exactly one element child whose tag names a file-level function. */
  function interiorOf(layer: t.JSXElement, inSchemaFn: boolean): InteriorSite | null {
    const elements = layer.children.filter((c) => !(t.isJSXText(c) && c.value.trim() === ""));
    const only = elements.length === 1 ? elements[0] : null;
    if (!only || !t.isJSXElement(only)) return null;
    const name = jsxName(only.openingElement.name);
    if (name === null || !(helperNames.has(name) || localComponents.has(name)) || KIND_BY_NAME.has(name)) return null;
    const { props, locked, bound } = attributesOf(only.openingElement, inSchemaFn);
    return {
      component: name,
      range: rangeOf(only),
      openingTag: rangeOf(only.openingElement),
      props,
      lockedProps: locked,
      boundProps: bound,
    };
  }

  /**
   * An element written once in an accepted `.map`: one site per entry, under the id the entry gives it. A prop that is
   * a plain read of the entry (`in={t.at}`) stands at the entry's value; the rest stand as written in the map.
   */
  function indexRepeated(path: NodePath<t.JSXElement>, kind: Kind, name: string, info: MapInfo): void {
    const opening = path.node.openingElement;
    const idAttr = attributeNamed(opening, "id");
    const idExpr = idAttr && t.isJSXExpressionContainer(idAttr.value) ? idAttr.value.expression : idAttr?.value;
    const ids = idAttr ? idsOf(idExpr, info) : null;
    if (!ids?.ok) {
      anonymous.push(
        ids
          ? { kind, range: rangeOf(path.node), reason: ids.reason, repeat: true }
          : { kind, range: rangeOf(path.node), reason: "missing id" },
      );
      return;
    }
    const root = path.node === info.body;
    const first = root ? siblingIndexOf(path.parentPath.parentPath?.parentPath as NodePath) : siblingIndexOf(path);
    const { props: written, bound } = attributesOf(opening, true);
    const interior = name === "Layer" ? interiorOf(path.node, true) : null;
    if (interior)
      for (const [prop, key] of Object.entries(interior.boundProps)) bound[`${INTERIOR_PREFIX}${prop}`] = key;
    const closing = path.node.closingElement;
    const indent = indentOf(text, path.node.start ?? 0);
    ids.ids.forEach((id, k) => {
      const env = envOf(info, k);
      const entry = info.list.entries[k] as t.ObjectExpression;
      const values = info.list.values[k] as Record<string, Json>;
      const props = new Map<string, PropSite>();
      for (const [prop, site] of written) {
        // React's own: the key a `.map` gives each element is no prop of it.
        if (prop === "key") continue;
        const attr = attributeNamed(opening, prop);
        const field =
          attr && t.isJSXExpressionContainer(attr.value) ? entryField(attr.value.expression, info.param) : null;
        const inEvery =
          field !== null && info.writable.has(field) && info.list.values.every((v) => Object.hasOwn(v, field));
        const at = inEvery ? fieldRange(entry, field as string) : null;
        props.set(
          prop,
          at && field !== null
            ? {
                name: prop,
                range: site.range,
                valueRange: at,
                literal: values[field] as Json,
                isExpression: false,
                entryField: field,
              }
            : site,
        );
      }
      const idProp = props.get("id");
      idSites.push({ id, range: idProp?.entryField && idProp.valueRange ? idProp.valueRange : rangeOf(entry) });
      const childText = textFor(path.node, env);
      elements.set(id, {
        generated: false,
        id,
        kind,
        name,
        range: rangeOf(path.node),
        openingTag: rangeOf(opening),
        closingTag: closing ? rangeOf(closing) : null,
        childrenRange: closing ? [opening.end ?? 0, closing.start ?? 0] : null,
        ...(childText !== undefined ? { text: childText } : {}),
        props,
        parent: enclosingElementId(path, env),
        siblingIndex: root ? first + k : first,
        lockedProps: [],
        boundProps: bound,
        indent,
        ...(interior ? { interior: { ...interior, lockedProps: [] } } : {}),
        repeat: repeatSite(info, k),
      });
    });
  }

  // The nth use of each helper, in the order the resolver calls them.
  const used = new Map<string, number>();
  const ordered = [...calls].sort((a, b) => {
    const x = callOrder.get(a) as readonly number[];
    const y = callOrder.get(b) as readonly number[];
    return (
      (x[0] as number) - (y[0] as number) || (x[1] as number) - (y[1] as number) || (x[2] as number) - (y[2] as number)
    );
  });
  for (const site of ordered) {
    const n = used.get(site.helper) ?? 0;
    (site as { callIndex: number }).callIndex = n;
    used.set(site.helper, n + 1);
  }

  // Clips written straight in the composition are its main track: they answer to it, and a site with no tags stands
  // for it, spanning from the first of them to the last.
  if (compositionId !== null && !elements.has(MAIN_TRACK_ID)) {
    const direct = [...elements.values()]
      .filter((e) => e.parent === compositionId && onMainTrack(e.kind))
      .sort((a, b) => outerRange(a)[0] - outerRange(b)[0]);
    const first = direct[0];
    const last = direct[direct.length - 1];
    if (first && last) {
      const firstRange = outerRange(first);
      for (const e of direct) elements.set(e.id, { ...e, parent: MAIN_TRACK_ID });
      elements.set(MAIN_TRACK_ID, {
        generated: false,
        id: MAIN_TRACK_ID,
        kind: "track",
        name: "Track",
        range: [firstRange[0], outerRange(last)[1]],
        openingTag: [firstRange[0], firstRange[0]],
        closingTag: null,
        childrenRange: null,
        props: new Map(),
        parent: compositionId,
        siblingIndex: -1,
        lockedProps: [],
        boundProps: {},
        indent: first.repeat ? indentOf(text, firstRange[0]) : first.indent,
        implicit: true,
      });
    }
  }

  return {
    text,
    ast,
    elements,
    calls,
    helpers,
    defaults,
    hasSchema,
    hasDefaultExport,
    compositionId,
    anonymous,
    dynamic,
    idSites,
    strays,
  };
}

/** The text an element's site stands in: the `.map` that makes it, for an element written once in one. */
export function outerRange(site: Pick<ElementSite, "range" | "repeat">): Range {
  return site.repeat?.mapRange ?? site.range;
}

function attributeNamed(opening: t.JSXOpeningElement, name: string): t.JSXAttribute | undefined {
  return opening.attributes.find(
    (a): a is t.JSXAttribute => t.isJSXAttribute(a) && t.isJSXIdentifier(a.name, { name }),
  );
}

/** The text an element written once in a `.map` holds for one entry: its children read with the entry. */
function textFor(node: t.JSXElement, env: EntryEnv): string | undefined {
  if (node.children.length === 0) return undefined;
  let out = "";
  for (const child of t.react.buildChildren(node)) {
    const value = evalWith(child as t.Node, env);
    if (!value.ok || (typeof value.value !== "string" && typeof value.value !== "number")) return undefined;
    out += String(value.value);
  }
  return out;
}

function jsxName(name: t.JSXOpeningElement["name"]): string | null {
  if (t.isJSXIdentifier(name)) return name.name;
  if (t.isJSXMemberExpression(name) && t.isJSXIdentifier(name.property)) return name.property.name;
  return null;
}

function propSite(attr: t.JSXAttribute): PropSite {
  const name = (attr.name as t.JSXIdentifier).name;
  const value = attr.value;
  if (!value) return { name, range: rangeOf(attr), valueRange: null, literal: true, isExpression: false };
  if (t.isStringLiteral(value))
    return { name, range: rangeOf(attr), valueRange: rangeOf(value), literal: value.value, isExpression: false };
  if (t.isJSXExpressionContainer(value)) {
    const expr = value.expression;
    const lit = literalOf(expr);
    const entries = !lit.ok && KEYED_PROPS.has(name) ? entriesOf(expr) : undefined;
    return {
      name,
      range: rangeOf(attr),
      valueRange: rangeOf(expr),
      literal: lit.value,
      isExpression: !lit.ok,
      ...(entries ? { entries } : {}),
    };
  }
  return { name, range: rangeOf(attr), valueRange: rangeOf(value), literal: undefined, isExpression: true };
}

/** The keys of an object literal whose every property is a plain `key: value`; undefined for any other expression. */
function entriesOf(node: t.Node): PropEntry[] | undefined {
  if (!t.isObjectExpression(node)) return undefined;
  const out: PropEntry[] = [];
  for (const p of node.properties) {
    if (!t.isObjectProperty(p) || p.computed) return undefined;
    const key = t.isIdentifier(p.key) ? p.key.name : t.isStringLiteral(p.key) ? p.key.value : null;
    if (key === null) return undefined;
    const lit = literalOf(p.value);
    out.push({ key, range: rangeOf(p), valueRange: rangeOf(p.value), literal: lit.value, isExpression: !lit.ok });
  }
  return out;
}

/** Evaluate a literal expression (numbers, strings, booleans, null, arrays and objects of literals, template strings without holes). */
export function literalOf(node: t.Node | null | undefined): { ok: boolean; value: Json | undefined } {
  if (!node) return { ok: false, value: undefined };
  if (t.isStringLiteral(node)) return { ok: true, value: node.value };
  if (t.isNumericLiteral(node)) return { ok: true, value: node.value };
  if (t.isBooleanLiteral(node)) return { ok: true, value: node.value };
  if (t.isNullLiteral(node)) return { ok: true, value: null };
  if (t.isTemplateLiteral(node) && node.expressions.length === 0)
    return { ok: true, value: node.quasis.map((q) => q.value.cooked ?? "").join("") };
  if (t.isUnaryExpression(node) && node.operator === "-" && t.isNumericLiteral(node.argument))
    return { ok: true, value: -node.argument.value };
  if (t.isTSAsExpression(node) || t.isTSSatisfiesExpression(node) || t.isParenthesizedExpression(node))
    return literalOf(node.expression);
  if (t.isArrayExpression(node)) {
    const out: Json[] = [];
    for (const el of node.elements) {
      const r = literalOf(el as t.Node | null);
      if (!r.ok) return { ok: false, value: undefined };
      out.push(r.value as Json);
    }
    return { ok: true, value: out };
  }
  if (t.isObjectExpression(node)) {
    const out: Record<string, Json> = {};
    for (const p of node.properties) {
      if (!t.isObjectProperty(p) || p.computed) return { ok: false, value: undefined };
      const key = t.isIdentifier(p.key) ? p.key.name : t.isStringLiteral(p.key) ? p.key.value : null;
      if (key === null) return { ok: false, value: undefined };
      const r = literalOf(p.value);
      if (!r.ok) return { ok: false, value: undefined };
      out[key] = r.value as Json;
    }
    return { ok: true, value: out };
  }
  return { ok: false, value: undefined };
}

function isVocabularyTag(node: t.JSXElement): boolean {
  const name = jsxName(node.openingElement.name);
  return name !== null && KIND_BY_NAME.has(name);
}

/** The text a JSX element's children make, as the JSX transform reads them; undefined unless all are literal text. */
function literalText(node: t.JSXElement): string | undefined {
  if (node.children.length === 0) return undefined;
  let out = "";
  for (const child of t.react.buildChildren(node)) {
    const lit = literalOf(child as t.Node);
    if (!lit.ok || typeof lit.value !== "string") return undefined;
    out += lit.value;
  }
  return out;
}

/** Whether a function's JSX names any vocabulary element. */
function namesElements(fn: t.Function): boolean {
  let found = false;
  t.traverseFast(fn.body, (node) => {
    if (!found && t.isJSXElement(node) && isVocabularyTag(node)) found = true;
  });
  return found;
}

/** The tag name of the JSX element this one sits in, within the same function; null at the function's edge. */
function nearestElement(path: { parentPath: unknown }): string | null {
  let p = (path as { parentPath: { node: t.Node; parentPath: unknown } | null }).parentPath;
  while (p && !t.isFunction(p.node)) {
    if (t.isJSXElement(p.node)) return jsxName(p.node.openingElement.name);
    p = p.parentPath as typeof p;
  }
  return null;
}

function hookCalls(fn: t.Function): string[] {
  const hooks: string[] = [];
  t.traverseFast(fn.body, (node) => {
    if (t.isCallExpression(node) && t.isIdentifier(node.callee) && /^use[A-Z]/.test(node.callee.name))
      hooks.push(node.callee.name);
  });
  return hooks;
}

/** One entry of an accepted `.map`, for reading what the element written once in it gives for that entry. */
interface EntryEnv {
  readonly param: string;
  readonly indexParam?: string;
  readonly entry: Json;
  readonly index: number;
  /** The JSX the map's callback returns: ids written inside it are read for the entry. */
  readonly body: Range;
}

function envOf(info: MapInfo, index: number): EntryEnv {
  return {
    param: info.param,
    ...(info.indexParam !== undefined ? { indexParam: info.indexParam } : {}),
    entry: info.list.values[index] as Json,
    index,
    body: rangeOf(info.body),
  };
}

/**
 * The id of the vocabulary element this JSX sits in, looking through HTML and other components as `collect` does. With
 * `env`, an element written once in a `.map` is read for that entry.
 */
function enclosingElementId(path: { parentPath: unknown }, env?: EntryEnv): string | null {
  let p = (path as { parentPath: { node: t.Node; parentPath: unknown } | null }).parentPath;
  while (p) {
    if (t.isJSXElement(p.node) && !isVocabularyTag(p.node)) {
      p = p.parentPath as typeof p;
      continue;
    }
    if (t.isJSXElement(p.node)) {
      // The composition is filed as "composition" whatever id it is written with, so its children point there.
      if (jsxName(p.node.openingElement.name) === "Composition") return "composition";
      for (const attr of p.node.openingElement.attributes) {
        if (t.isJSXAttribute(attr) && t.isJSXIdentifier(attr.name) && attr.name.name === "id") {
          const value = t.isJSXExpressionContainer(attr.value) ? attr.value.expression : attr.value;
          const node = p.node;
          const inBody = env && (node.start ?? 0) >= env.body[0] && (node.end ?? 0) <= env.body[1];
          const id = inBody
            ? evalWith(value as t.Node | null | undefined, env)
            : literalOf(value as t.Node | null | undefined);
          return id.ok && typeof id.value === "string" ? id.value : null;
        }
      }
      // A kind with an id of its own when the file writes none (the slides) is filed under that.
      const kind = KIND_BY_NAME.get(jsxName(p.node.openingElement.name) ?? "");
      return (kind && defaultIdOf(kind)) ?? null;
    }
    p = p.parentPath as typeof p;
  }
  return null;
}

export function indentOf(text: string, pos: number): string {
  const lineStart = text.lastIndexOf("\n", pos - 1) + 1;
  const prefix = text.slice(lineStart, pos);
  return /^\s*$/.test(prefix) ? prefix : "";
}

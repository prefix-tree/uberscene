import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from "react";

import { isVocabulary, keepsInterior } from "@uberscene/kit/schema";
import { hasProp, type Placement } from "@uberscene/sdk/resolver";

/**
 * Walk the file's element tree the way the kit's `collect` does (fragments,
 * vocabulary elements, pure helpers expanded by calling them) and record the
 * children of every `<Layer id>`: the resolver drops them, the Player renders them.
 */
export function indexLayerInteriors(element: ReactNode): Map<string, ReactNode> {
  const out = new Map<string, ReactNode>();
  walk(element, out);
  return out;
}

const byProps = new WeakMap<object, ReadonlyMap<string, ReactNode>>();
const NONE: ReadonlyMap<string, ReactNode> = new Map();

/**
 * The `<Layer>` interiors of the scene a placement draws inside itself (`<Nested of={Scene}>`): the scene's own element
 * tree, made by calling it with the placement's props as `resolveScene` does, keyed by the scene's own ids. Each
 * placement has a map of its own, so two instances of a scene never share one. Empty for an element that places no
 * scene written as a function.
 */
export function sceneInteriors(p: Placement): ReadonlyMap<string, ReactNode> {
  if (!hasProp(p, "of")) return NONE;
  const hit = byProps.get(p.props);
  if (hit) return hit;
  const { of, ...rest } = p.props;
  let out = NONE;
  if (typeof of === "function") {
    try {
      const tree = of(rest);
      if (isValidElement(tree)) out = indexLayerInteriors(tree);
    } catch {
      // A scene that throws was already reported when it was resolved.
    }
  }
  byProps.set(p.props, out);
  return out;
}

function walk(node: ReactNode, out: Map<string, ReactNode>): void {
  Children.forEach(node, (child) => {
    if (!isValidElement(child)) return;
    const element = child as ReactElement<Record<string, unknown>>;
    const type = element.type;
    if (type === Fragment) {
      walk(element.props.children as ReactNode, out);
      return;
    }
    if (isVocabulary(type)) {
      if (keepsInterior(type.kind)) {
        if (typeof element.props.id === "string") out.set(element.props.id, element.props.children as ReactNode);
        return;
      }
      walk(element.props.children as ReactNode, out);
      return;
    }
    if (typeof type === "function") {
      try {
        walk((type as (props: Record<string, unknown>) => ReactNode)(element.props), out);
      } catch {
        // A helper that throws was already reported by collect().
      }
      return;
    }
    walk(element.props.children as ReactNode, out);
  });
}

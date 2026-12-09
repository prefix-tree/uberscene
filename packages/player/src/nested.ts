import { hasProp, type Placement, type ResolvedState, resolveScene, sceneArgs } from "@uberscene/sdk/resolver";

import type { ResolveNested } from "./model/frame-plan";

/** A number for each function or other object met in a scene's `props`, so two of them are told apart by identity. */
const identities = new WeakMap<object, number>();
let nextIdentity = 0;

/**
 * A key for the `props` a scene is called with: the same for equal plain values, and different for a different
 * function or element among them. A nested element without `props` has the empty key, as one scene always had.
 */
function propsKey(p: Placement): string {
  const given = hasProp(p, "props") ? p.props.props : undefined;
  if (given === undefined) return "";
  return JSON.stringify(sceneArgs({ props: given }), (_, v: unknown) => {
    const plain = typeof v !== "function" && !(typeof v === "object" && v !== null && "$$typeof" in v);
    if (plain) return v;
    let n = identities.get(v as object);
    if (n === undefined) identities.set(v as object, (n = nextIdentity++));
    return `\u0000${n}`;
  });
}

/**
 * Resolves `<Nested of={Scene}>` through the SDK's `resolveScene`, once per scene and the `props` it is called
 * with. An `of` that is not a component resolves to nothing; the resolver has said so on the element.
 */
export function makeNestedResolver(parent: () => ResolvedState): ResolveNested {
  const cache = new WeakMap<object, Map<string, ResolvedState>>();
  return (p: Placement) => {
    const of = hasProp(p, "of") ? p.props.of : undefined;
    if (typeof of !== "function") return null;
    let byProps = cache.get(of as object);
    if (!byProps) cache.set(of as object, (byProps = new Map()));
    const key = propsKey(p);
    const hit = byProps.get(key);
    if (hit) return hit;
    const outer = parent();
    const state = resolveScene(of, p.props, outer.composition, outer.manifest);
    byProps.set(key, state);
    return state;
  };
}

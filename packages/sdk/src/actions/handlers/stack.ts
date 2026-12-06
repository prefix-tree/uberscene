// Children kept as an ordered collection under one element: the captions' cues.
import type { Kind } from "@uberscene/kit/schema";

import type { PatchLog } from "../../patches/types";
import type { ResolvedState } from "../../resolve/resolve";
import { rawNode, siblingBefore } from "../handler-kit";
import { type NodeSpec, nodeOfSpec } from "../types";

export function childrenOfKind(state: ResolvedState, parentId: string, kind: Kind) {
  return (rawNode(state, parentId)?.children ?? []).filter((c) => c.kind === kind);
}

/** Where a replaced collection sits: where its first member was, or after the other children when there was none. */
export function stackPosition(state: ResolvedState, parentId: string, kind: Kind): string | null {
  const first = childrenOfKind(state, parentId, kind)[0];
  return first ? siblingBefore(state, first.id) : lastNonStack(state, parentId, kind);
}

export function replaceAll(
  log: PatchLog,
  state: ResolvedState,
  parentId: string,
  kind: Kind,
  specs: readonly NodeSpec[],
  afterOverride?: string | null,
): void {
  const node = rawNode(state, parentId)!;
  let after: string | null = afterOverride !== undefined ? afterOverride : stackPosition(state, parentId, kind);
  for (const c of node.children) if (c.kind === kind) log.append({ op: "remove", id: c.id });
  for (const spec of specs) {
    log.append({ op: "insert", id: spec.id, parent: parentId, after, node: nodeOfSpec({ ...spec, kind }, parentId) });
    after = spec.id;
  }
}

export function lastNonStack(state: ResolvedState, parentId: string, kind: Kind): string | null {
  // Stacks are kept after the non-stack children so prop edits never reorder siblings of other kinds.
  const node = rawNode(state, parentId);
  const others = (node?.children ?? []).filter((c) => c.kind !== kind);
  const last = others[others.length - 1];
  return last ? last.id : null;
}

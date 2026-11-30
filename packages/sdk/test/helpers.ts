import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  type AssetManifest,
  buildSourceIndex,
  type CollectedTree,
  collectModule,
  Executor,
  endSeconds,
  lengthSeconds,
  type Placement,
  type ResolvedState,
  resolve,
  startSeconds,
} from "@uberscene/sdk";

import * as sample from "../fixtures/sample";
import { HANDLERS } from "../src/actions/handlers";
import type { ActionHandler } from "../src/actions/registry";

export const fixturesDir = join(import.meta.dirname, "..", "fixtures");
export const fixtureText = readFileSync(join(fixturesDir, "sample.tsx"), "utf8");
export const manifest = JSON.parse(readFileSync(join(fixturesDir, "sample.manifest.json"), "utf8")) as AssetManifest;

export function fixtureTree(withIndex = true): CollectedTree {
  return collectModule(sample, {}, withIndex ? { index: buildSourceIndex(fixtureText) } : {});
}

/**
 * Put a handler for an action only a test knows (`test/throws`) into the table, for this test file's run. The table
 * is typed over the real actions, so this is the one place it is written to.
 */
export function addTestHandler(handler: ActionHandler): void {
  if (Object.hasOwn(HANDLERS, handler.type)) throw new Error(`a handler for ${handler.type} exists`);
  (HANDLERS as Record<string, ActionHandler>)[handler.type] = handler;
}

export function fixtureExecutor(): Executor {
  return new Executor({ tree: fixtureTree(), manifest, now: () => 0 });
}

export interface SerializedItem {
  id: string;
  kind: string;
  track: string | null;
  parent: string | null;
  order: number;
  start: number;
  end: number;
  editable: string;
  props: string;
  interior?: string;
  text: string | undefined;
  errors: string[];
}

/** A stable view of a resolved state for equality checks: ids sorted, numbers rounded to the millisecond. */
export function serialize(state: ResolvedState, withProps = true): SerializedItem[] {
  const orderOf = (id: string, parent: string | null): number => {
    // The placement's children: the written ones, then the items its props derive (keys, effects, holds).
    const siblings = parent ? (state.items.get(parent)?.children ?? []) : [];
    return siblings.indexOf(id);
  };
  return [...state.items.values()]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((p) => ({
      id: p.id,
      kind: p.kind,
      track: p.track,
      parent: p.parent,
      order: orderOf(p.id, p.parent),
      start: round(p.range.start.toSeconds()),
      end: round(p.range.end.toSeconds()),
      editable: p.editable,
      props: withProps ? stable(state.tree.byId.get(p.id)?.props ?? p.props) : "",
      ...(withProps ? { interior: p.interior ? stable(p.interior.props) : "" } : {}),
      text: state.tree.byId.get(p.id)?.text,
      errors: p.errors.map((e) => e.code),
    }));
}

export function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function stable(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v as Record<string, unknown>)
            .filter(([, x]) => x !== undefined)
            .sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : typeof v === "function"
        ? `[fn ${(v as { name: string }).name}]`
        : v,
  );
}

/** A placement with its times as seconds beside it, to match `start`, `end` and `duration` in a test. */
export const seconds = (p: Placement | undefined) =>
  p && { ...p, start: startSeconds(p), end: endSeconds(p), duration: lengthSeconds(p) };

export { resolve };

/**
 * A placement's props as values of no known type, for a test that reads what the resolver wrote on an element of any
 * kind. Code narrows the placement instead (`placed`, `hasProp`).
 */
export function propsOf(p: Placement): Readonly<Record<string, unknown>>;
export function propsOf(p: Placement | undefined): Readonly<Record<string, unknown>> | undefined;
export function propsOf(p: Placement | undefined): Readonly<Record<string, unknown>> | undefined {
  return p?.props;
}

import { createElement, type ReactElement } from "react";

import { Composition } from "@uberscene/kit/schema";

import type { AssetManifest } from "../manifest/types";
import { collect } from "./collect";
import { type ResolvedState, resolve } from "./resolve";

export type SceneFn = (props: Record<string, unknown>) => ReactElement | null;

const isPlain = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) && !("$$typeof" in v);

/**
 * What a `<Nested>`'s scene is called with: its `props` when it has them, and otherwise the nested element's own
 * props, without `of` and `id`.
 */
export function sceneArgs(props: Readonly<Record<string, unknown>>): Record<string, unknown> {
  if (isPlain(props.props)) return props.props;
  const { of: _of, id: _id, props: _props, ...rest } = props;
  return rest;
}

/**
 * What the scene of a `<Nested>` with these props returns, called as `resolveScene` calls it; null when `of` is not
 * a component. The player walks it for what the resolver drops: the free code inside the scene's layers.
 */
export function sceneElement(props: Readonly<Record<string, unknown>>): ReactElement | null {
  const { of } = props;
  // A function of no known shape is called as it is: what it returns is taken to be what a scene returns.
  return typeof of === "function" ? of(sceneArgs(props)) : null;
}

/** A scene as `of` is typed: any component, whatever props it asks for. */
type SceneOf = (props: never) => unknown;

/** The scene called with `sceneArgs`: the one place it is taken to be a component of plain props. */
function called(of: SceneOf, props: Readonly<Record<string, unknown>>): ReactElement | null {
  return (of as SceneFn)(sceneArgs(props));
}

/** The scenes that are a composition of their own: resolved at their own size and rate, not the outer one's. */
const ownFrame = new WeakSet<ResolvedState>();

/**
 * Whether a scene `resolveScene` gave is a whole composition (the scene returned a `<Composition>`), with a frame
 * size and rate of its own, rather than tracks put in the outer composition's frame.
 */
export function isOwnComposition(scene: ResolvedState): boolean {
  return ownFrame.has(scene);
}

/**
 * Resolve a `<Nested of={Scene}>` interior. The scene is called with `sceneArgs`. When it returns tracks, they are
 * resolved inside a composition of the outer size and rate. When it returns a `<Composition>` (another file's
 * default export), that composition is resolved as it is, at its own size and rate: the nested element then fits
 * it into its box as it would a clip of that size. The player renders the result; `nested/extract` writes a scene
 * of tracks into the file.
 */
export function resolveScene(
  of: SceneOf,
  props: Readonly<Record<string, unknown>>,
  outer: { readonly fps: number; readonly width: number; readonly height: number },
  manifest: AssetManifest,
): ResolvedState {
  const inner = called(of, props);
  const whole = inner ? collect(inner) : undefined;
  // A composition the scene wrote, not the empty one `collect` stands in for a file that renders none.
  if (whole && whole.root.kind === Composition.kind && whole.byId.get(whole.root.id) === whole.root) {
    const state = resolve(whole, manifest);
    ownFrame.add(state);
    return state;
  }
  const element = createElement(
    Composition,
    { fps: outer.fps, width: outer.width, height: outer.height } as never,
    inner,
  );
  return resolve(collect(element as ReactElement), manifest);
}

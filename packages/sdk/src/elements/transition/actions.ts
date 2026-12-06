// The actions that are a transition's alone: adding one between two clips or at an edge, and setting its type.
import {
  defaultTransitionParams,
  isBuiltInTransition,
  isSequenceItem,
  shaderFor,
  TRANSITION_PARAMS,
  TRANSITION_TYPES,
} from "@uberscene/kit/schema";

import { carry, carryTransitionRemoval } from "../../actions/carry";
import {
  define,
  insertNode,
  isError,
  onElement,
  rawNode,
  rawProp,
  requireElement,
  requireUnlocked,
  setProps,
  siblingBefore,
} from "../../actions/handler-kit";
import type { Handlers } from "../../actions/registry";
import { type ActionError, invalid, nodeSpecOf, ok } from "../../actions/types";
import type { Json } from "../../patches/types";
import type { ResolvedState } from "../../resolve/resolve";
import { T } from "../../time";

function requireTransition(state: ResolvedState, id: string): ActionError | null {
  const node = rawNode(state, id);
  return node?.kind === "transition"
    ? null
    : { code: "ELEMENT_NOT_FOUND", message: `transition "${id}" does not exist`, path: "transitionId" };
}

function validateParams(
  state: ResolvedState,
  type: string,
  params: Readonly<Record<string, Json>> | undefined,
): ActionError | null {
  const declared = shaderFor(state.shaders, "transition", type);
  if (!(TRANSITION_TYPES as readonly string[]).includes(type) && !declared)
    return { code: "INVALID_PARAMS", message: `unknown transition "${type}"`, path: "type" };
  const result = (declared?.params ?? TRANSITION_PARAMS[type as keyof typeof TRANSITION_PARAMS]).safeParse(
    params ?? {},
  );
  return result.success ? null : { code: "INVALID_PARAMS", message: result.error.message, path: "params" };
}

export const transitionHandlers = {
  /** Between two adjacent siblings in a sequence track, or on one edge of a clip anywhere. */
  "transition/add": define({
    type: "transition/add",
    validate: (a, state) => {
      if (state.tree.byId.has(a.params.transitionId))
        return invalid({ code: "DUPLICATE_ID", message: `"${a.params.transitionId}" exists` });
      const bad = validateParams(state, a.params.type, a.params.params);
      if (bad) return invalid(bad);
      if (!(a.params.duration > 0))
        return invalid({ code: "INVALID_PARAMS", message: "duration must be positive", path: "duration" });
      if (Array.isArray(a.params.between)) {
        const [aId, bId] = a.params.between;
        const left = requireElement(state, aId, "between[0]");
        const right = requireElement(state, bId, "between[1]");
        if (isError(left)) return invalid(left);
        if (isError(right)) return invalid(right);
        const locked = requireUnlocked(state, left);
        if (locked) return invalid(locked);
        if (left.track !== right.track)
          return invalid({ code: "NOT_ADJACENT", message: "clips are on different tracks" });
        if (!isSequenceItem(left.kind) || !isSequenceItem(right.kind))
          return invalid({ code: "NOT_ADJACENT", message: "a transition needs a clip on each side" });
        if (siblingBefore(state, bId) !== aId)
          return invalid({ code: "NOT_ADJACENT", message: "clips must be adjacent siblings" });
        if (state.tracks.find((t) => t.id === left.track)?.layout !== "sequence")
          return invalid({
            code: "UNSUPPORTED_ON_LAYOUT",
            message: "between-transitions need a sequence track; use on/edge",
          });
        // In ticks, as the resolver checks: a clip from in 1.1 to out 2.3 is exactly 1.2 s, and a 1.2 s transition fits it.
        const length = T(a.params.duration);
        if (length.isAfter(left.range.duration) || length.isAfter(right.range.duration))
          return invalid({ code: "INSUFFICIENT_HANDLES", message: "transition is longer than one of its clips" });
        return ok;
      }
      const edgeForm = a.params.between as { on: string; edge: "in" | "out" };
      const target = requireElement(state, edgeForm.on, "between.on");
      if (isError(target)) return invalid(target);
      const locked = requireUnlocked(state, target);
      if (locked) return invalid(locked);
      return T(a.params.duration).isAtOrBefore(target.range.duration)
        ? ok
        : invalid({ code: "INSUFFICIENT_HANDLES", message: "transition is longer than the clip" });
    },
    apply: (a, log, ctx) => {
      const params = {
        ...(isBuiltInTransition(a.params.type) ? defaultTransitionParams(a.params.type) : {}),
        ...(a.params.params ?? {}),
      } as Record<string, Json>;
      const props: Record<string, Json> = {
        id: a.params.transitionId,
        type: a.params.type,
        duration: a.params.duration,
        params,
      };
      if (Array.isArray(a.params.between)) {
        const left = rawNode(ctx.before, a.params.between[0])!;
        insertNode(log, left.parent as string, left.id, { id: a.params.transitionId, kind: "transition", props });
      } else {
        const edgeForm = a.params.between as { on: string; edge: "in" | "out" };
        const target = rawNode(ctx.before, edgeForm.on)!;
        props.on = edgeForm.on;
        props.edge = edgeForm.edge;
        insertNode(log, target.parent as string, target.id, { id: a.params.transitionId, kind: "transition", props });
      }
    },
    invert: (a) => ({ type: "transition/remove", params: { transitionId: a.params.transitionId } }),
    fold: () => [],
  }),
  "transition/remove": define(
    carry(
      {
        type: "transition/remove",
        targets: onElement({ param: "transitionId", kinds: ["transition"], onLocked: true, onOpaque: true }),
        validate: (a, state) => {
          const e = requireTransition(state, a.params.transitionId);
          return e ? invalid(e) : ok;
        },
        apply: (a, log) => log.append({ op: "remove", id: a.params.transitionId }),
        invert: (a, before) => {
          const node = rawNode(before, a.params.transitionId)!;
          return {
            type: "transition/restore",
            params: {
              transitionId: a.params.transitionId,
              node: nodeSpecOf(node),
              trackId: node.parent as string,
              after: siblingBefore(before, a.params.transitionId),
            },
          };
        },
        fold: () => [],
      },
      (a, before) => carryTransitionRemoval(a.params.transitionId, before),
    ),
  ),
  "transition/restore": define({
    type: "transition/restore",
    validate: (a, state) =>
      state.tree.byId.has(a.params.transitionId)
        ? invalid({ code: "DUPLICATE_ID", message: `"${a.params.transitionId}" exists` })
        : ok,
    apply: (a, log) => insertNode(log, a.params.trackId, a.params.after, a.params.node),
    invert: (a) => ({ type: "transition/remove", params: { transitionId: a.params.transitionId } }),
    fold: () => [],
  }),
  "transition/update": define({
    type: "transition/update",
    targets: onElement({ param: "transitionId", kinds: ["transition"], onLocked: true, onOpaque: true }),
    validate: (a, state) => {
      const e = requireTransition(state, a.params.transitionId);
      if (e) return invalid(e);
      const type = a.params.type ?? String(rawProp(state, a.params.transitionId, "type") ?? "crossfade");
      const params =
        a.params.type && a.params.params === undefined
          ? undefined
          : {
              ...((rawProp(state, a.params.transitionId, "params") ?? {}) as Record<string, Json>),
              ...(a.params.params ?? {}),
            };
      const bad = validateParams(state, type, params);
      if (bad) return invalid(bad);
      if (a.params.duration !== undefined && !(a.params.duration > 0))
        return invalid({ code: "INVALID_PARAMS", message: "duration must be positive", path: "duration" });
      return ok;
    },
    apply: (a, log, ctx) => {
      const props: Record<string, Json | undefined> = {};
      if (a.params.type !== undefined) {
        props.type = a.params.type;
        props.params = {
          ...(isBuiltInTransition(a.params.type) ? defaultTransitionParams(a.params.type) : {}),
          ...(a.params.params ?? {}),
        } as Json;
      } else if (a.params.params !== undefined) {
        props.params = {
          ...((rawProp(ctx.before, a.params.transitionId, "params") ?? {}) as Record<string, Json>),
          ...a.params.params,
        };
      }
      if (a.params.duration !== undefined) props.duration = a.params.duration;
      setProps(log, a.params.transitionId, props);
    },
    invert: (a, before) => ({
      type: "source/setProps",
      params: {
        id: a.params.transitionId,
        props: {
          type: rawProp(before, a.params.transitionId, "type"),
          params: rawProp(before, a.params.transitionId, "params"),
          duration: rawProp(before, a.params.transitionId, "duration"),
        },
      },
    }),
    fold: () => [],
  }),
} satisfies Handlers;

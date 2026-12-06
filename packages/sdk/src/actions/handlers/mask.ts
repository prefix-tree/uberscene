import { capabilitiesOf, type Kind } from "@uberscene/kit/schema";

import type { Json } from "../../patches/types";
import {
  define,
  isError,
  onElement,
  rawNode,
  rawProp,
  requireElement,
  requireNotOpaque,
  requireUnlocked,
  setProps,
  siblingBefore,
  validateTarget,
} from "../handler-kit";
import type { Handlers } from "../registry";
import { invalid, nodeOfSpec, nodeSpecOf, ok } from "../types";
import { lastNonStack } from "./stack";

/** Whether a kind takes a `<Mask>` child: one written under any other kind is dropped when the file is read. */
const takesMask = (kind: Kind): boolean => capabilitiesOf(kind).childKinds.includes("mask");

export const maskHandlers = {
  "mask/create": define({
    type: "mask/create",
    targets: onElement({ param: "parentId", literalOnly: true, when: (item) => takesMask(item.kind) }),
    validate: (a, state) => {
      if (state.tree.byId.has(a.params.id))
        return invalid({ code: "DUPLICATE_ID", message: `"${a.params.id}" exists` });
      const parent = requireElement(state, a.params.parentId, "parentId");
      if (isError(parent)) return invalid(parent);
      const refused = requireUnlocked(state, parent) ?? requireNotOpaque(parent);
      if (refused) return invalid(refused);
      if (parent.editable === "generated")
        return invalid({ code: "OPAQUE_TARGET", message: `"${parent.id}" is generated; bake it first` });
      return takesMask(parent.kind)
        ? ok
        : invalid({ code: "INVALID_PARAMS", message: `<${parent.kind}> cannot carry a mask` });
    },
    apply: (a, log, ctx) =>
      log.append({
        op: "insert",
        id: a.params.id,
        parent: a.params.parentId,
        after: lastNonStack(ctx.before, a.params.parentId, "mask"),
        node: nodeOfSpec(
          { id: a.params.id, kind: "mask", props: { ...a.params.props, id: a.params.id } },
          a.params.parentId,
        ),
      }),
    invert: (a) => ({ type: "mask/remove", params: { id: a.params.id } }),
    fold: () => [],
  }),
  "mask/update": define({
    type: "mask/update",
    targets: onElement({ kinds: ["mask"] }),
    validate: (a, state) => {
      const base = validateTarget(state, a.params.id, Object.keys(a.params.props));
      if (!base.valid) return base;
      return state.items.get(a.params.id)!.kind === "mask"
        ? ok
        : invalid({ code: "INVALID_PARAMS", message: "not a mask" });
    },
    apply: (a, log) => setProps(log, a.params.id, a.params.props),
    invert: (a, before) => {
      const prior: Record<string, Json | undefined> = {};
      for (const prop of Object.keys(a.params.props)) prior[prop] = rawProp(before, a.params.id, prop);
      return { type: "source/setProps", params: { id: a.params.id, props: prior } };
    },
    fold: () => [],
  }),
  "mask/setPath": define({
    type: "mask/setPath",
    targets: onElement({ kinds: ["mask"] }),
    validate: (a, state) => validateTarget(state, a.params.id, ["path"]),
    apply: (a, log) => setProps(log, a.params.id, { path: a.params.path, shape: undefined }),
    invert: (a, before) => ({
      type: "source/setProps",
      params: {
        id: a.params.id,
        props: { path: rawProp(before, a.params.id, "path"), shape: rawProp(before, a.params.id, "shape") },
      },
    }),
    fold: () => [],
  }),
  "mask/remove": define({
    type: "mask/remove",
    targets: onElement({ kinds: ["mask"] }),
    validate: (a, state) =>
      rawNode(state, a.params.id)?.kind === "mask"
        ? validateTarget(state, a.params.id, [])
        : invalid({ code: "ELEMENT_NOT_FOUND", message: `mask "${a.params.id}" does not exist` }),
    apply: (a, log) => log.append({ op: "remove", id: a.params.id }),
    invert: (a, before) => {
      const node = rawNode(before, a.params.id)!;
      return {
        type: "mask/restore",
        params: {
          id: a.params.id,
          parentId: node.parent as string,
          node: nodeSpecOf(node),
          after: siblingBefore(before, a.params.id),
        },
      };
    },
    fold: () => [],
  }),
  "mask/restore": define({
    type: "mask/restore",
    validate: (a, state) =>
      state.tree.byId.has(a.params.id)
        ? invalid({ code: "DUPLICATE_ID", message: `"${a.params.id}" exists` })
        : validateTarget(state, a.params.parentId, []),
    apply: (a, log) =>
      log.append({
        op: "insert",
        id: a.params.id,
        parent: a.params.parentId,
        after: a.params.after,
        node: nodeOfSpec({ ...a.params.node, kind: "mask" }, a.params.parentId),
      }),
    invert: (a) => ({ type: "mask/remove", params: { id: a.params.id } }),
    fold: () => [],
  }),
} satisfies Handlers;

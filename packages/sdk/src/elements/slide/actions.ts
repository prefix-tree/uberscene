// The actions on a carousel's slides: adding one, taking one away with what it holds, and moving one to another
// place. A slide's number is its place, so none of them writes a number.
import { carry } from "../../actions/carry";
import { define, insertNode, lastChildId, rawNode, siblingBefore, uniqueId } from "../../actions/handler-kit";
import { repairsOf } from "../../actions/ref-repairs";
import type { Handlers } from "../../actions/registry";
import { type ActionError, invalid, type NodeSpec, nodeSpecOf, ok } from "../../actions/types";
import type { Json } from "../../patches/types";

type Tree = Parameters<typeof rawNode>[0];
type Node = NonNullable<ReturnType<typeof rawNode>>;

/** The composition's `<Slides>`: the first one written. */
function slidesOf(state: Tree): Node | undefined {
  return state.tree.root.children.find((c) => c.kind === "slides");
}

/** The slides a `<Slides>` holds, in the file's order: positions count these. */
const slideIds = (holder: Node): string[] => holder.children.filter((c) => c.kind === "slide").map((c) => c.id);

/** The slide named `id`, or the error that says there is none. */
function slideNamed(state: Tree, id: string): Node | ActionError {
  const node = rawNode(state, id);
  return node?.kind === "slide" ? node : { code: "ELEMENT_NOT_FOUND", message: `slide "${id}" does not exist` };
}

/** The slide after which one stands to be at `position` among `ids`: null for the first place. */
function before(ids: readonly string[], position: number | undefined): string | null {
  const at = Math.max(0, Math.min(position ?? ids.length, ids.length));
  return at === 0 ? null : (ids[at - 1] as string);
}

/** The `<Slides>` that removing `slideId` leaves with nothing in it: the slide is all it holds. */
function emptied(state: Tree, slideId: string): Node | undefined {
  const holder = rawNode(state, rawNode(state, slideId)?.parent ?? "");
  return holder?.kind === "slides" && holder.children.length === 1 ? holder : undefined;
}

export const slideHandlers = {
  "slide/add": define({
    type: "slide/add",
    validate: (a, state) => {
      if (rawNode(state, a.params.slideId) || state.items.has(a.params.slideId))
        return invalid({ code: "DUPLICATE_ID", message: `"${a.params.slideId}" exists` });
      if (a.params.slides && (a.params.slides.node.kind !== "slides" || rawNode(state, a.params.slides.node.id)))
        return invalid({
          code: "INVALID_PARAMS",
          message: "slides.node must be a <Slides> the file does not have",
          path: "slides",
        });
      if (a.params.node && (a.params.node.kind !== "slide" || a.params.node.id !== a.params.slideId))
        return invalid({
          code: "INVALID_PARAMS",
          message: `node must be the slide "${a.params.slideId}"`,
          path: "node",
        });
      return ok;
    },
    apply: (a, log, ctx) => {
      const holder = slidesOf(ctx.before);
      const props: Record<string, Json> = { id: a.params.slideId };
      if (a.params.duration !== undefined) props.duration = a.params.duration;
      const spec: NodeSpec = a.params.node ?? { id: a.params.slideId, kind: "slide", props, children: [] };
      if (holder) {
        insertNode(log, holder.id, before(slideIds(holder), a.params.position), spec);
        return;
      }
      // The first slide comes with its <Slides>: after everything the composition holds, or where an undo says.
      const root = ctx.before.tree.root.id;
      const id = uniqueId(ctx.before, "slides");
      const made: NodeSpec = a.params.slides?.node ?? { id, kind: "slides", props: { id } };
      insertNode(log, root, a.params.slides ? a.params.slides.after : lastChildId(ctx.before, root), {
        ...made,
        children: [spec],
      });
    },
    invert: (a) => ({ type: "slide/remove", params: { slideId: a.params.slideId } }),
    fold: () => [],
  }),
  "slide/remove": define(
    carry(
      {
        type: "slide/remove",
        validate: (a, state) => {
          const slide = slideNamed(state, a.params.slideId);
          return "code" in slide ? invalid(slide) : ok;
        },
        // A <Slides> left with nothing in it goes with its last slide.
        apply: (a, log, ctx) =>
          log.append({ op: "remove", id: emptied(ctx.before, a.params.slideId)?.id ?? a.params.slideId }),
        invert: (a, state) => {
          const slide = rawNode(state, a.params.slideId) as Node;
          const holder = rawNode(state, slide.parent ?? "");
          const gone = emptied(state, slide.id);
          return {
            type: "slide/add",
            params: {
              slideId: slide.id,
              position: holder ? slideIds(holder).indexOf(slide.id) : 0,
              node: nodeSpecOf(slide),
              // The <Slides> that went with it comes back with it, in its place and with its props.
              ...(gone
                ? { slides: { node: { ...nodeSpecOf(gone), children: [] }, after: siblingBefore(state, gone.id) } }
                : {}),
            },
          };
        },
        fold: () => [],
      },
      // What a track's removal carries (a duck under it, a camera's push for what is on it) goes with each of its tracks.
      (a, state) => {
        const slide = rawNode(state, a.params.slideId);
        const pre = (slide?.children ?? []).flatMap((c) => (c.kind === "track" ? repairsOf("track", c.id, state) : []));
        return pre.length > 0 ? { pre } : null;
      },
    ),
  ),
  "slide/reorder": define({
    type: "slide/reorder",
    validate: (a, state) => {
      const slide = slideNamed(state, a.params.slideId);
      return "code" in slide ? invalid(slide) : ok;
    },
    apply: (a, log, ctx) => {
      const slide = rawNode(ctx.before, a.params.slideId) as Node;
      const holder = rawNode(ctx.before, slide.parent ?? "") as Node;
      const others = slideIds(holder).filter((id) => id !== slide.id);
      log.append({ op: "move", id: slide.id, parent: holder.id, after: before(others, a.params.position) });
    },
    invert: (a, state) => {
      const slide = rawNode(state, a.params.slideId) as Node;
      const holder = rawNode(state, slide.parent ?? "");
      return {
        type: "slide/reorder",
        params: { slideId: slide.id, position: holder ? slideIds(holder).indexOf(slide.id) : 0 },
      };
    },
    fold: () => [],
  }),
} satisfies Handlers;

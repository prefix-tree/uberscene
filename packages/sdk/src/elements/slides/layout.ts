// The shape of a file's `<Slides>`, read for the resolver: when each slide shows, which tracks each holds, and what
// is wrong with where a slide or the slides stand. The resolver asks here, so the two kinds are named in their own
// folders only.
import { DERIVED_KINDS, Time, TimeRange } from "@uberscene/kit/schema";

import type { ResolveError } from "../../resolve/errors";
import type { CollectedNode } from "../../resolve/tree";
import { lengthOr, T } from "../../time";

/** One `<Slide>` of the file's `<Slides>`: a stretch of the video. */
export interface ResolvedSlide {
  readonly id: string;
  /** Its place among the slides, from 1. */
  readonly number: number;
  /** When it shows: from the end of the slide before it (the first from 0), for its length. */
  readonly range: TimeRange;
}

const isSlides = (node: CollectedNode): boolean => node.kind === "slides";
const isSlide = (node: CollectedNode): boolean => node.kind === "slide";
const isTrack = (node: CollectedNode): boolean => node.kind === "track";

/** The slides `node` holds, when it is a `<Slides>`: none for anything else. */
const slidesOf = (node: CollectedNode): CollectedNode[] => (isSlides(node) ? node.children.filter(isSlide) : []);

/** Each track written in a slide of `node`, in the file's order, when `node` is a `<Slides>`. */
export function eachSlideTrack(node: CollectedNode, visit: (track: CollectedNode) => void): void {
  for (const slide of slidesOf(node)) for (const track of slide.children) if (isTrack(track)) visit(track);
}

/** When each slide shows, where the last one ends, and the slide each of their tracks is in. */
export interface SlideLayout {
  readonly slides: readonly ResolvedSlide[];
  readonly end: Time;
  readonly ofTrack: ReadonlyMap<CollectedNode, ResolvedSlide>;
}

const NO_SLIDES: SlideLayout = { slides: [], end: Time.ZERO, ofTrack: new Map() };

/**
 * Lays the slides out, each from the end of the one before and the first from 0. A slide is as long as its own
 * `duration`, or as its `<Slides>` says (a second, when that says nothing). Lengths are added as ticks, so a slide
 * starts on the tick the last one ends on. A second `<Slides>`, which the resolver reports, carries on from the first.
 * `props` gives a node's parsed props.
 */
export function layOutSlides(
  root: CollectedNode,
  props: (node: CollectedNode) => Readonly<Record<string, unknown>>,
): SlideLayout {
  if (!root.children.some(isSlides)) return NO_SLIDES;
  const slides: ResolvedSlide[] = [];
  const ofTrack = new Map<CollectedNode, ResolvedSlide>();
  let end = Time.ZERO;
  for (const holder of root.children) {
    if (!isSlides(holder)) continue;
    const each = lengthOr(props(holder).duration, 1);
    for (const node of slidesOf(holder)) {
      const range = TimeRange.clamped(end, T(lengthOr(props(node).duration, each)));
      const slide: ResolvedSlide = { id: node.id, number: slides.length + 1, range };
      slides.push(slide);
      end = range.end;
      for (const track of node.children) if (isTrack(track)) ofTrack.set(track, slide);
    }
  }
  return { slides, end, ofTrack };
}

/** A child of the composition read as the slides: the tracks to place, in order, and what is wrong with its shape. */
export interface SlidesRead {
  /** Whether it is a `<Slides>`: the composition has one. */
  readonly holder: boolean;
  readonly tracks: readonly CollectedNode[];
  readonly errors: readonly ResolveError[];
}

/**
 * Reads `child`, a child of the composition, as the slides or as a slide written outside them; undefined for any
 * other child. `first` is the `<Slides>` the composition already has, when it has one. Each error names its fix.
 */
export function readSlides(child: CollectedNode, first: CollectedNode | undefined): SlidesRead | undefined {
  if (isSlide(child))
    return {
      holder: false,
      tracks: [],
      errors: [
        {
          code: "INVALID_CHILD",
          id: child.id,
          message: `<Slide> belongs inside <Slides>: wrap the slides of <Composition> in one <Slides>`,
        },
      ],
    };
  if (!isSlides(child)) return undefined;
  const errors: ResolveError[] = [];
  const tracks: CollectedNode[] = [];
  if (first)
    errors.push({
      code: "INVALID_CHILD",
      id: child.id,
      message: `a composition has one <Slides>: move these slides into <Slides id="${first.id}">`,
    });
  for (const inner of child.children) {
    if (isSlide(inner)) {
      for (const held of inner.children) {
        if (isTrack(held)) tracks.push(held);
        else if (!DERIVED_KINDS.has(held.kind))
          errors.push({
            code: "INVALID_CHILD",
            id: held.id,
            message: `<Slide> holds <Track>s only: put <${held.kind}> in a <Track> of <Slide id="${inner.id}">`,
          });
      }
    } else if (!DERIVED_KINDS.has(inner.kind))
      errors.push({
        code: "INVALID_CHILD",
        id: inner.id,
        message: isTrack(inner)
          ? `<Slides> holds <Slide>s only: put <Track id="${inner.id}"> in a <Slide>, or outside <Slides> to show on every slide`
          : `<Slides> holds <Slide>s only: put <${inner.kind}> in a <Track> of a <Slide>`,
      });
  }
  return { holder: true, tracks, errors };
}

/** Why `node` cannot stand inside a `<Camera>`, when it is the slides or a slide: the fix. Undefined for anything else. */
export function slidesInCamera(node: CollectedNode): string | undefined {
  return isSlides(node) || isSlide(node)
    ? "<Slides> cannot go inside a <Camera>: write it straight in <Composition>, beside the camera"
    : undefined;
}

/** The slides of `node` with the tracks each holds, when `node` is a `<Slides>`; undefined for anything else. */
export function slidesStructure(
  node: CollectedNode,
): readonly { readonly slide: CollectedNode; readonly tracks: readonly CollectedNode[] }[] | undefined {
  if (!isSlides(node)) return undefined;
  return slidesOf(node).map((slide) => ({ slide, tracks: slide.children.filter(isTrack) }));
}

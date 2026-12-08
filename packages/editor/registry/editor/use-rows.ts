import { useMemo } from "react";

import { useEditor } from "@uberscene/editor";
import { timelineRows } from "@uberscene/sdk";

/** The timeline as rows, grouped by track. Every block below reads the editor through this and the editor's hooks. */
export function useRows() {
  const { state } = useEditor();
  return useMemo(() => {
    const rows = timelineRows(state);
    const byTrack = rows.tracks.map((t) => ({ track: t, rows: rows.elements.filter((e) => e.track === t.id) }));
    return {
      ...rows,
      byTrack,
      /** The tracks in drawing order, each run of one slide's tracks under its slide. */
      groups: grouped(byTrack, rows.slides ?? []),
      /** The camera, when the file has one: it moves every track that names it. */
      camera: rows.elements.find((e) => e.kind === "camera"),
    };
  }, [state]);
}

/** Runs of tracks that share a slide, or share having none, in the order the tracks are in. */
function grouped<T extends { readonly track: { readonly slide?: string } }, S extends { readonly id: string }>(
  byTrack: readonly T[],
  slides: readonly S[],
): { readonly slide: S | undefined; readonly tracks: readonly T[] }[] {
  const groups: { slide: S | undefined; tracks: T[] }[] = [];
  const add = (slide: S | undefined): { slide: S | undefined; tracks: T[] } => {
    const group = { slide, tracks: [] as T[] };
    groups.push(group);
    return group;
  };
  /** The slides not listed yet: one with no tracks still gets its heading, in its place. */
  let next = 0;
  let last: { slide: S | undefined; tracks: T[] } | undefined;
  for (const entry of byTrack) {
    const at = slides.findIndex((s) => s.id === entry.track.slide);
    if (at >= 0) for (; next < at; next++) last = add(slides[next]);
    const slide = at >= 0 ? slides[at] : undefined;
    if (!last || last.slide !== slide) last = add(slide);
    if (at >= 0) next = Math.max(next, at + 1);
    last.tracks.push(entry);
  }
  for (; next < slides.length; next++) add(slides[next]);
  return groups;
}

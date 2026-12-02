// How the MrBeast short frames its source, shared by the short (`hundred-videos.tsx`) and the reel that shows it
// beside the raw footage (`raw-vs-edit.tsx`), so the reel's crop frame is always the crop the short really uses.

// The source is 1920x1080 and cuts between two cameras, at these seconds of the excerpt.
export const TO_LEX = 341 / 30;
export const TO_BEAST = 471 / 30;
export const END = 44;

// A framing is the part of the source that is shown and where it sits. The part is fitted to the frame's width, so
// a 9:16 part fills the frame and a wider one makes a panel; `y` is the height of its middle, from the frame's top.
export interface Framing {
  readonly crop: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  readonly y: number;
}
// MrBeast sits right of centre. Full screen: a 9:16 column round him, the full height of the source.
export const BEAST_FULL: Framing = { crop: { x: 0.52, y: 0, width: 0.316, height: 1 }, y: 960 };
// Explain: the same shot wider (831 px of the source, shown 1.3 times) and pinned to the top of the frame, so the
// face sits in the upper part of what a phone leaves clear and there is room under it for a graphic. The footage
// is then 1404 px tall; the scrim below hides where it ends.
const EXPLAIN_HEIGHT = 1404;
export const BEAST_EXPLAIN: Framing = {
  crop: { x: 0.471, y: 0, width: 0.433, height: 1 },
  y: EXPLAIN_HEIGHT / 2,
};
// Lex sits left of centre: a 9:16 column round him.
export const LEX_FULL: Framing = { crop: { x: 0.206, y: 0, width: 0.316, height: 1 }, y: 960 };

/** How long a move between the two layouts takes. */
export const MOVE = 0.5;

/**
 * The short's parts, in the excerpt's seconds, with the framing each starts in and the one it eases to over `MOVE`.
 * `graphic` marks the parts where the short lays a graphic under his face.
 */
export const PARTS = [
  { id: "us", label: "HOOK", from: 0.44, framing: BEAST_FULL, to: BEAST_FULL, graphic: false },
  { id: "hundred", label: "100 VIDEOS", from: 6.06, framing: BEAST_FULL, to: BEAST_EXPLAIN, graphic: true },
  { id: "how", label: "QUESTION", from: TO_LEX, framing: LEX_FULL, to: LEX_FULL, graphic: false },
  { id: "list", label: "5 POINTS", from: TO_BEAST, framing: BEAST_EXPLAIN, to: BEAST_EXPLAIN, graphic: true },
  { id: "infinite", label: "INFINITE WAYS", from: 29.48, framing: BEAST_EXPLAIN, to: BEAST_EXPLAIN, graphic: true },
  { id: "perfect", label: "END", from: 41.28, framing: BEAST_EXPLAIN, to: BEAST_FULL, graphic: false },
] as const;

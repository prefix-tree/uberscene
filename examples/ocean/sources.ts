// What the ocean film is made of: stretches of Pixabay footage (the Pixabay Content License) and Freesound recordings
// (CC0), each fetched into media/ by scripts/prepare.ts with the nature film's scripts/fetch.ts. Nothing here is
// committed media: the ids and seconds are enough to fetch the same stretch again. CREDITS.md is written from what was
// fetched.
import type { Source } from "../nature/scripts/fetch";

/** The footage: eight seconds of each, kept at 1080 high. Its own sound is not used: the places are laid as sounds. */
export const FOOTAGE: readonly Source[] = [
  { id: "barrel", ref: "pixabay:13772", from: 5, to: 13, what: "a surfer under a big breaking wave, from the air" },
  { id: "turn", ref: "pixabay:8033", from: 0, to: 8, what: "a surfer turning on a standing wave, close" },
  { id: "reef-fish", ref: "pixabay:123270", from: 0, to: 8, what: "striped fish over a reef" },
  { id: "gulls", ref: "pixabay:140111", from: 2, to: 10, what: "gulls over the sea at sunset" },
  { id: "foam-aerial", ref: "pixabay:160767", from: 1, to: 9, what: "white water over rocks, from above" },
  { id: "rock-spray", ref: "pixabay:183955", from: 6, to: 14, what: "a wave bursting on red rocks" },
  { id: "turtle", ref: "pixabay:120390", from: 0, to: 8, what: "a sea turtle swimming past, close" },
  { id: "point", ref: "pixabay:132846", from: 5, to: 13, what: "a wave peeling along a point, from the air" },
  {
    id: "topdown",
    ref: "pixabay:36611",
    from: 2,
    to: 10,
    what: "a surfer riding into white water, from straight above",
  },
  { id: "big-wave", ref: "pixabay:110734", from: 3, to: 11, what: "a surfer on the face of a big wave" },
  { id: "under-surface", ref: "pixabay:123274", from: 8, to: 16, what: "fish under the sunlit surface" },
  { id: "shore-aerial", ref: "pixabay:369090", from: 4, to: 12, what: "waves washing up an orange beach, from above" },
  { id: "lip", ref: "pixabay:35119", from: 4, to: 12, what: "a wave's lip curling and breaking" },
  {
    id: "paddlers",
    ref: "pixabay:36608",
    from: 3,
    to: 11,
    what: "a line of surfers paddling into white water, from above",
  },
  { id: "sunset-wave", ref: "pixabay:353078", from: 4, to: 12, what: "a wave breaking over rocks at sunset, low" },
  { id: "night-foam", ref: "pixabay:248156", from: 5, to: 13, what: "white water on dark sea, from above" },
  { id: "dark-wave", ref: "pixabay:283533", from: 6, to: 14, what: "a dark wave rearing and breaking" },
  { id: "crash", ref: "pixabay:214592", from: 3, to: 11, what: "a wave crashing in green water" },
  { id: "rocks-splash", ref: "pixabay:137002", from: 20, to: 28, what: "a wave splashing over a black rock" },
  { id: "rocks-close", ref: "pixabay:180705", from: 8, to: 16, what: "spray bursting over a rocky shore, low" },
];

/** The recordings: the places' sounds (the footage keeps none) and the three cues laid on the picture. */
export const SOUNDS: readonly Source[] = [
  { id: "surf-near", ref: "freesound:553135", from: 0, to: 8, what: "waves breaking close" },
  { id: "surf-far", ref: "freesound:577324", from: 10, to: 18, what: "distant surf crashing, summer" },
  { id: "rocks", ref: "freesound:376800", from: 2, to: 10, what: "waves crashing into rocks" },
  { id: "underwater", ref: "freesound:504641", from: 0, to: 8, what: "underwater ambience" },
  { id: "gull-cries", ref: "freesound:207131", from: 1, to: 9, what: "seagulls circling" },
  { id: "wind", ref: "freesound:659004", from: 10, to: 18, what: "wind on an ocean shore" },
  { id: "big-waves", ref: "freesound:412308", from: 10, to: 18, what: "big waves hitting land" },
  { id: "whoosh", ref: "freesound:425700", from: 0, to: 2, what: "a low woosh" },
  { id: "splash", ref: "freesound:442773", from: 0, to: 2.2, what: "a big water splash" },
  { id: "paddle", ref: "freesound:316574", from: 0, to: 2.5, what: "a heavy paddle stroke in water" },
];

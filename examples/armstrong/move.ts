// The whole move so far: the opening, the desk, then out to the Moon and into the lander. One room, one lens; each chapter says what happens in its own
// stretch, and the film asks the chapter the moment falls in.
import type { ThreeSetupFunction } from "@uberscene/kit";

import { D, desk, shotAt as deskShot, trainerAt } from "./desk";
import type { Shot, Vec } from "./lens";
import { landerAt, M, moon, shotAt as moonShot } from "./moon";
import { capsuleAt, opening, shotAt as openingShot, S } from "./opening";
import { room } from "./set";

export const LENGTH = M.end;

export function shotAt(time: number): Shot {
  if (time < S.end) return openingShot(time);
  return time < D.end ? deskShot(time) : moonShot(time);
}

/** What is said, low in the frame, and over which stretch. */
export const PHRASES = [
  { from: S.desk - 1.1, to: S.model + 0.5, text: "BEFORE THE MOON\nHE NEARLY DIED TWICE" },
  { from: S.space + 0.5, to: S.whip + 0.2, text: "ONE TURN\nA SECOND" },
  { from: S.clear + 0.1, to: S.end + 0.3, text: "HE GOT IT\nHOME" },
  { from: D.start + 0.9, to: D.trainer + 0.5, text: "TWO YEARS LATER" },
  { from: D.trainer + 0.7, to: D.back - 0.2, text: "HIS TRAINER\nFAILED" },
  { from: D.back + 0.1, to: D.page + 0.3, text: "BACK AT HIS DESK\nTHAT AFTERNOON" },
  { from: D.year + 0.9, to: D.end, text: "JULY 20" },
  { from: M.start + 1.4, to: M.lander - 0.2, text: "240,000 MILES\nFROM THAT DESK" },
  { from: M.panel + 0.2, to: M.again - 0.2, text: "PROGRAM ALARM" },
  { from: M.again + 0.2, to: M.end, text: "THEN ANOTHER" },
] as const;

/** What is named in the frame: the words, the stretch, and the point the leader line holds to. */
export const LABELS: readonly { from: number; to: number; text: string; note: string; at: (time: number) => Vec }[] = [
  { from: S.dark + 0.5, to: S.whip - 0.1, text: "[ GEMINI 8 ]", note: "MARCH 1966", at: capsuleAt },
  { from: D.lift + 0.8, to: D.back + 0.6, text: "[ EJECTED ]", note: "MAY 1968", at: trainerAt },
  { from: M.lander + 0.3, to: M.whole, text: "[ EAGLE ]", note: "LUNAR MODULE", at: landerAt },
];

export const film: ThreeSetupFunction = (setup) => {
  const made = room(setup);
  const first = opening(setup, made);
  const second = desk(setup, made);
  const third = moon(setup, made);
  return ({ time }) => {
    // The opening leaves the room as the desk finds it: the capsule gone, the lamp on.
    first(Math.min(time, S.end));
    if (time >= S.end) second(time);
    if (time >= D.end) third(time);
  };
};

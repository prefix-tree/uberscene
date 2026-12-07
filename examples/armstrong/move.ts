// The whole move so far: the opening, the desk, the Moon and the lander on their prints, into the lander, down
// to the ground and home. One room, one lens; each chapter says what happens in its own
// stretch, and the film asks the chapter the moment falls in.
import type { ThreeSetupFunction } from "@uberscene/kit";

import { descent, shotAt as descentShot, L } from "./descent";
import { D, desk, shotAt as deskShot, trainerAt } from "./desk";
import { H, home, shotAt as homeShot, screenAt } from "./home";
import type { Shot, Vec } from "./lens";
import { landerAt, M, moon, shotAt as moonShot } from "./moon";
import { capsuleAt, opening, shotAt as openingShot, S } from "./opening";
import { LAMP_AT, room } from "./set";

export const LENGTH = H.end;

export function shotAt(time: number): Shot {
  if (time < S.end) return openingShot(time);
  if (time < D.end) return deskShot(time);
  if (time < M.end) return moonShot(time);
  return time < L.end ? descentShot(time) : homeShot(time);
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
  { from: M.start + 1.2, to: M.eagle - 0.6, text: "240,000 MILES\nFROM THAT DESK" },
  { from: M.panel + 0.2, to: M.again - 0.2, text: "PROGRAM ALARM" },
  { from: M.again + 0.2, to: M.end, text: "THEN ANOTHER" },
  { from: L.over - 0.4, to: L.stick - 0.3, text: "THE COMPUTER WAS\nFLYING THEM INTO ROCKS" },
  { from: L.stick, to: L.ring - 0.1, text: "HE TOOK\nTHE STICK" },
  { from: L.ring + 0.6, to: L.thirty - 0.1, text: "SIXTY SECONDS\nOF FUEL" },
  { from: L.thirty + 0.1, to: L.tip + 0.6, text: "THIRTY" },
  { from: L.line + 0.6, to: L.flat - 0.2, text: "HIS HEART: 150\nHIS VOICE: STEADY" },
  { from: L.flat + 0.9, to: L.end + 0.4, text: "“THE EAGLE\nHAS LANDED”" },
  { from: H.start + 1.5, to: H.glide - 0.2, text: "600 MILLION PEOPLE\nWERE WATCHING" },
  { from: H.glide + 0.5, to: H.face - 0.2, text: "NONE OF THEM SAW" },
  { from: H.face + 0.4, to: H.end, text: "THE THIRTY\nSECONDS" },
] as const;

/** What is named in the frame: the words, the stretch, and the point the leader line holds to. */
export const LABELS: readonly { from: number; to: number; text: string; note: string; at: (time: number) => Vec }[] = [
  { from: S.dark + 0.5, to: S.whip - 0.1, text: "[ GEMINI 8 ]", note: "MARCH 1966", at: capsuleAt },
  { from: D.lift + 0.8, to: D.back + 0.6, text: "[ EJECTED ]", note: "MAY 1968", at: trainerAt },
  { from: M.stand + 1.1, to: M.dive + 0.2, text: "[ EAGLE ]", note: "LUNAR MODULE", at: landerAt },
  { from: H.desk - 0.4, to: H.glide + 0.2, text: "[ LIVE ]", note: "20 JULY 1969", at: screenAt },
];

export const film: ThreeSetupFunction = (setup) => {
  const made = room(setup);
  const first = opening(setup, made);
  const second = desk(setup, made);
  const third = moon(setup, made);
  const fourth = descent(setup, made);
  const fifth = home(setup, made, fourth.away);
  return ({ time }) => {
    made.key.target.position.set(...LAMP_AT);
    // The opening leaves the room as the desk finds it: the capsule gone, the lamp on.
    first(Math.min(time, S.end));
    if (time >= S.end) second(time);
    if (time >= D.end) third(time);
    if (time >= M.end) fourth.at(Math.min(time, L.end));
    if (time >= L.end) fifth(time);
  };
};

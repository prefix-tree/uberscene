// "30 seconds": Neil Armstrong's landing, as one camera move through one world (`world.ts`). This file is the
// animatic: the whole path with every transition in place, on estimated times, before the voice and the look.
//
// The words here are the narration's phrases, shown while they would be said; the labels that name things travel
// with them in the world.
import { Composition, fontFamily, googleFont, Layer, Three, Track, useLayer } from "@uberscene/kit";

import { LENGTH, T, world } from "./world";

export const condensed = googleFont("Oswald", { weights: [600, 700] });
export const mono = googleFont("JetBrains Mono", { weights: [500, 600, 700] });
const CONDENSED = fontFamily(condensed, "sans-serif");

/** The narration's phrases, each with the stretch of the film it is said over. */
const PHRASES = [
  { from: T.open + 0.6, to: T.through - 0.4, text: "BEFORE THE MOON\nHE NEARLY DIED TWICE" },
  { from: T.capsule + 1.2, to: T.capsule + 3, text: "GEMINI 8\nMARCH 1966" },
  { from: T.capsule + 3.2, to: T.whip, text: "ONE TURN\nA SECOND" },
  { from: T.print + 0.8, to: T.desk + 0.8, text: "HE GOT IT\nHOME" },
  { from: T.trainer + 0.3, to: T.sky, text: "TWO YEARS LATER\nTHE TRAINER FAILED" },
  { from: T.night + 0.2, to: T.year, text: "BACK AT HIS DESK\nTHAT AFTERNOON" },
  { from: T.year + 1.2, to: T.tilt, text: "JULY 20" },
  { from: T.moon + 0.5, to: T.lander, text: "240,000 MILES\nFROM THAT DESK" },
  { from: T.display + 0.3, to: T.alarm, text: "PROGRAM ALARM" },
  { from: T.alarm + 0.2, to: T.glow, text: "THEN ANOTHER" },
  { from: T.descent + 1, to: T.descent + 3, text: "THE COMPUTER WAS\nFLYING THEM INTO ROCKS" },
  { from: T.descent + 3.3, to: T.drawing, text: "HE TOOK\nTHE STICK" },
  { from: T.ring + 0.3, to: T.pulse, text: "SIXTY SECONDS.\nTHIRTY SECONDS." },
  { from: T.flat + 1.6, to: T.horizon + 0.3, text: "THEN STILLNESS" },
  { from: T.horizon + 0.6, to: T.screen - 0.9, text: "“THE EAGLE\nHAS LANDED”" },
  { from: T.control + 0.2, to: T.control + 2.6, text: "600,000,000\nWERE WATCHING" },
  { from: T.home + 0.4, to: T.face - 0.3, text: "NONE OF THEM SAW" },
  { from: T.face + 0.6, to: T.end, text: "THE THIRTY\nSECONDS" },
] as const;

/** The phrase being said, low in the frame, in condensed capitals. */
function Phrases() {
  const { time } = useLayer();
  const said = PHRASES.find((phrase) => time >= phrase.from && time < phrase.to);
  if (!said) return null;
  const opacity = Math.min(1, (time - said.from) / 0.15, (said.to - time) / 0.15);
  return (
    <div
      style={{
        position: "absolute",
        left: 80,
        right: 80,
        top: 1290,
        textAlign: "center",
        whiteSpace: "pre-line",
        fontFamily: CONDENSED,
        fontWeight: 700,
        fontSize: 84,
        lineHeight: 1.08,
        letterSpacing: 1,
        color: "#ffffff",
        textShadow: "0 4px 30px rgba(0, 0, 0, 0.75)",
        opacity,
      }}
    >
      {said.text}
    </div>
  );
}

export default function Video() {
  return (
    <Composition fps={30} width={1080} height={1920} background={{ type: "color", color: "#030406" }}>
      <Track id="world" layout="free">
        <Three id="stage" start={0} duration={LENGTH} setup={world} />
      </Track>
      <Track id="words" layout="free">
        <Layer id="phrases" start={0} duration={LENGTH}>
          <Phrases />
        </Layer>
      </Track>
    </Composition>
  );
}

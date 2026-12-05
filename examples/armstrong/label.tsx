// The film's type, as the reference has it: a bracket label on a leader line that travels with what it names, and
// the narration's phrases in condensed capitals low in the frame.
import { fontFamily, googleFont, useLayer } from "@uberscene/kit";

import { project } from "./lens";
import { LABELS, PHRASES, shotAt } from "./move";

export const condensed = googleFont("Oswald", { weights: [600, 700] });
export const mono = googleFont("JetBrains Mono", { weights: [500, 600, 700] });
const CONDENSED = fontFamily(condensed, "sans-serif");
const MONO = fontFamily(mono, "monospace");

/** A dark edge and a soft shade under white type, so it reads on a white print too. */
const SHADE = "0 2px 5px rgba(0, 0, 0, 0.85), 0 4px 30px rgba(0, 0, 0, 0.75)";

/** The frame the type is laid out for; the layer scales it to the composition. */
const [WIDTH, HEIGHT] = [1080, 1920];

/** 0 outside the stretch, 1 inside it, with a short fade at each end. */
const shown = (time: number, from: number, to: number, fade = 0.15) =>
  Math.max(0, Math.min(1, (time - from) / fade, (to - time) / fade));

export function Type({ size }: { size: number }) {
  const { time } = useLayer();
  const said = PHRASES.find((phrase) => time >= phrase.from && time < phrase.to);
  const label = LABELS.find((one) => time >= one.from && time < one.to);
  const named = label ? shown(time, label.from, label.to, 0.2) : 0;
  const at = label ? project(shotAt(time), label.at(time), WIDTH / HEIGHT) : { x: 0, y: 0, ahead: false };
  // The dot sits on the capsule; the line runs down and left from it to the words.
  const [dotX, dotY] = [at.x * WIDTH - 30, at.y * HEIGHT + 40];
  // The words sit under the dot, at the end of a line straight down from it.
  const [textX, textY] = [Math.max(200, Math.min(WIDTH - 200, dotX)), Math.min(1150, dotY + 330)];
  const drawn = Math.min(1, named * 1.6);
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: WIDTH,
        height: HEIGHT,
        transform: `scale(${size})`,
        transformOrigin: "0 0",
      }}
    >
      {label && named > 0 && at.ahead ? (
        <>
          <svg
            width={WIDTH}
            height={HEIGHT}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              opacity: named,
              filter: "drop-shadow(0 1px 3px rgba(0, 0, 0, 0.9))",
            }}
          >
            <title>{label.text}</title>
            <circle cx={dotX} cy={dotY} r={7} fill="#ffffff" />
            <polyline
              points={`${dotX},${dotY} ${dotX + (textX - dotX) * drawn},${dotY + (textY - 22 - dotY) * drawn}`}
              fill="none"
              stroke="#ffffff"
              strokeWidth={2.5}
            />
          </svg>
          <div
            style={{
              position: "absolute",
              left: textX - 300,
              width: 600,
              textAlign: "center",
              top: textY,
              fontFamily: MONO,
              fontWeight: 600,
              fontSize: 38,
              letterSpacing: 3,
              color: "#ffffff",
              textShadow: SHADE,
              opacity: shown(time, label.from + 0.3, label.to, 0.2),
            }}
          >
            {label.text}
            <div style={{ fontWeight: 500, fontSize: 28, opacity: 0.7, marginTop: 8 }}>{label.note}</div>
          </div>
        </>
      ) : null}
      {said ? (
        <div
          style={{
            position: "absolute",
            left: 80,
            right: 80,
            top: 1330,
            textAlign: "center",
            whiteSpace: "pre-line",
            fontFamily: CONDENSED,
            fontWeight: 700,
            fontSize: 84,
            lineHeight: 1.08,
            letterSpacing: 1,
            color: "#ffffff",
            textShadow: SHADE,
            opacity: shown(time, said.from, said.to),
          }}
        >
          {said.text}
        </div>
      ) : null}
    </div>
  );
}

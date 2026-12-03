// One example per built-in effect and transition, for the reference: what it shows, and the whole file that renders
// it. The docs generator writes each file to examples/showcase/effects/ or transitions/, the showcase renders it, and
// the reference page shows the video above the same file, so the code and the video cannot disagree.
//
// Every demo looks alike, so the pages read as one gallery:
// - colour, footage, basic adjustments, vignette and grain: one of the four coffee shots (colour on the red cup, the
//   lens and print looks on the espresso machine, the frame-wide looks on the wide pour, the rest on the close pour),
//   the effect keyed from where it changes nothing up to its example value, then held, so the video shows the change;
// - title looks: one word over the espresso machine, defocused and darkened like a title card's ground, the look keyed up the same way;
// - transitions: one coffee shot into another, the pair turning through the four shots, at the transition's defaults.
import type { EFFECTS, TRANSITIONS } from "../packages/kit/src/effects/registry";

export const EXAMPLE_WIDTH = 640;
export const EXAMPLE_HEIGHT = 360;
export const EXAMPLE_SECONDS = 3;

type Value = string | number | boolean | readonly Value[];

/** A param keyed from `from` (where the effect changes nothing, or a plain start) to `to`. */
interface Animate {
  readonly param: string;
  readonly from: Value;
  readonly to: Value;
}

interface EffectDemo {
  /** One line on what the effect does, for the reference and the top of the file. */
  readonly text: string;
  /** What it is drawn on: a shot, a title, a keyed layer over a shot, or a pinned shot over another. */
  readonly on: "shot" | "title" | "key" | "pin";
  readonly params?: Readonly<Record<string, Value>>;
  readonly animate?: readonly Animate[];
  /** The shot it is drawn on, when not the close-up. */
  readonly shot?: Shot;
}

interface Shot {
  readonly src: string;
  readonly in: number;
}

/** The shot most demos use: the pour, close up, where the picture moves. */
const SHOT: Shot = { src: "coffee", in: 12 };
/** The same scene wide: the kettle pouring, a person at the right edge. */
const WIDE: Shot = { src: "coffeeWide", in: 4 };
/** An espresso machine filling a glass, on a dark wall. */
const ESPRESSO: Shot = { src: "espresso", in: 2 };
/** Espresso running into a red paper cup: the strongest colour of the four. */
const RED: Shot = { src: "redCup", in: 18 };
/** The pairs the transitions turn through, so neighbouring pages do not show the same cut. */
const PAIRS: readonly (readonly [Shot, Shot])[] = [
  [SHOT, WIDE],
  [{ src: "espresso", in: 14 }, RED],
  [
    { src: "coffeeWide", in: 12 },
    { src: "espresso", in: 26 },
  ],
  [
    { src: "redCup", in: 6 },
    { src: "coffee", in: 4 },
  ],
];

const line = [
  [0, 0],
  [1, 1],
];

export const EFFECT_DEMOS: Readonly<Record<keyof typeof EFFECTS, EffectDemo>> = {
  brightness: {
    text: "Lightens or darkens the picture.",
    on: "shot",
    shot: ESPRESSO,
    animate: [{ param: "amount", from: 0, to: 0.3 }],
  },
  contrast: {
    text: "Pushes lights and darks apart, or pulls them together.",
    on: "shot",
    shot: ESPRESSO,
    animate: [{ param: "amount", from: 0, to: 0.5 }],
  },
  saturation: { text: "Makes colours richer or greyer.", on: "shot", animate: [{ param: "amount", from: 0, to: 0.8 }] },
  hue: {
    text: "Turns every colour around the colour wheel.",
    on: "shot",
    shot: RED,
    animate: [{ param: "angle", from: 0, to: 180 }],
  },
  grayscale: { text: "Takes the colour out.", on: "shot", animate: [{ param: "amount", from: 0, to: 1 }] },
  sepia: {
    text: "Tones the picture brown, like an old print.",
    on: "shot",
    shot: RED,
    animate: [{ param: "amount", from: 0, to: 1 }],
  },
  invert: { text: "Turns the picture into its negative.", on: "shot", animate: [{ param: "amount", from: 0, to: 1 }] },
  blur: {
    text: "Softens the picture; the radius is the Gaussian's standard deviation, in pixels.",
    on: "shot",
    shot: ESPRESSO,
    animate: [{ param: "radius", from: 0, to: 8 }],
  },
  shadow: {
    text: "Casts a soft drop shadow behind the element's own shape.",
    on: "title",
    params: { x: 8, y: 8, blur: 3 },
    animate: [{ param: "opacity", from: 0, to: 0.9 }],
  },
  vignette: {
    text: "Darkens the edges of a clip, a nested sequence, or everything beneath an adjustment.",
    on: "shot",
    shot: WIDE,
    animate: [{ param: "amount", from: 0, to: 0.9 }],
  },
  grain: {
    text: "Adds moving film grain to a clip, a nested sequence, or everything beneath an adjustment.",
    on: "shot",
    shot: WIDE,
    animate: [{ param: "amount", from: 0, to: 0.6 }],
  },
  levels: {
    text: "Sets the black point, the white point and the gamma between them.",
    on: "shot",
    shot: RED,
    animate: [{ param: "black", from: 0, to: 0.15 }],
  },
  lut: {
    text: "Grades through a 3D lookup table from a `.cube` file.",
    on: "shot",
    shot: RED,
    params: { src: "asset:warm" },
    animate: [{ param: "amount", from: 0, to: 1 }],
  },
  exposure: {
    text: "Brightens or darkens in stops, as a camera would.",
    on: "shot",
    shot: RED,
    animate: [{ param: "stops", from: 0, to: 1 }],
  },
  vibrance: {
    text: "Lifts the muted colours more than the strong ones.",
    on: "shot",
    shot: RED,
    animate: [{ param: "amount", from: 0, to: 0.8 }],
  },
  whiteBalance: {
    text: "Warms or cools the picture, and tints it toward green or magenta.",
    on: "shot",
    shot: RED,
    animate: [{ param: "temperature", from: 0, to: 0.6 }],
  },
  shadowsHighlights: {
    text: "Opens up the shadows or holds back the highlights.",
    on: "shot",
    shot: WIDE,
    animate: [{ param: "shadows", from: 0, to: 0.7 }],
  },
  recolor: {
    text: "Turns one colour into another and leaves the rest: a red cup made green.",
    on: "shot",
    shot: RED,
    params: { from: "#c4202b", to: "#2f9e4f" },
    animate: [{ param: "amount", from: 0, to: 1 }],
  },
  duotone: {
    text: "Maps the picture's brightness onto two colours.",
    on: "shot",
    shot: RED,
    animate: [{ param: "amount", from: 0, to: 1 }],
  },
  curves: {
    text: "Reshapes the tones through curves, for all channels or each one.",
    on: "shot",
    shot: RED,
    animate: [
      {
        param: "rgb",
        from: line,
        to: [
          [0, 0],
          [0.25, 0.15],
          [0.75, 0.88],
          [1, 1],
        ],
      },
    ],
  },
  colorKey: {
    text: "Makes one colour transparent: a green screen.",
    on: "key",
    params: { color: "#00b140" },
    animate: [{ param: "tolerance", from: 0, to: 0.3 }],
  },
  regionBlur: {
    text: "Blurs a box of the frame, to hide a face, a person, a plate or a screen.",
    on: "shot",
    shot: WIDE,
    params: { box: [0.66, 0, 0.34, 1], roundness: 0.3, feather: 16 },
    animate: [{ param: "radius", from: 0, to: 18 }],
  },
  cornerPin: {
    text: "Moves the picture's four corners, to place it in a screen or a frame.",
    on: "pin",
    animate: [
      { param: "topLeft", from: [0, 0], to: [0.2, 0.14] },
      { param: "topRight", from: [1, 0], to: [0.84, 0.06] },
      { param: "bottomRight", from: [1, 1], to: [0.88, 0.9] },
      { param: "bottomLeft", from: [0, 1], to: [0.14, 0.82] },
    ],
  },
  zoomBlur: {
    text: "Streaks the picture out from a centre.",
    on: "shot",
    shot: ESPRESSO,
    animate: [{ param: "length", from: 0, to: 60 }],
  },
  chromaticAberration: {
    text: "Splits red and blue apart, as a cheap lens does.",
    on: "shot",
    shot: ESPRESSO,
    animate: [{ param: "distance", from: 0, to: 10 }],
  },
  glow: {
    text: "Lights a halo around the bright parts. For the haze of footage's own highlights, use `bloom`.",
    on: "title",
    animate: [{ param: "intensity", from: 0, to: 2 }],
  },
  outline: {
    text: "Draws a line around the element's shape.",
    on: "title",
    params: { color: "#f4efe6" },
    animate: [{ param: "thickness", from: 0, to: 4 }],
  },
  longShadow: {
    text: "Extrudes a long, hard shadow from the element's shape.",
    on: "title",
    params: { color: "#5a3a22", length: 160 },
    animate: [{ param: "opacity", from: 0, to: 1 }],
  },
  bevel: {
    text: "Gives the element's shape a raised, lit edge.",
    on: "title",
    animate: [{ param: "amount", from: 0, to: 0.8 }],
  },
  halftone: {
    text: "Prints the picture as a screen of dots, in one ink or four.",
    on: "shot",
    shot: ESPRESSO,
    params: { size: 7 },
    animate: [{ param: "amount", from: 0, to: 1 }],
  },
  pixelate: {
    text: "Turns the picture, or a box of it, into a coarse mosaic.",
    on: "shot",
    shot: WIDE,
    params: { box: [0.66, 0, 0.34, 1] },
    animate: [{ param: "size", from: 1, to: 18 }],
  },
  scanlines: {
    text: "Lays the dark lines of an old screen over the picture.",
    on: "shot",
    shot: ESPRESSO,
    params: { spacing: 4, speed: 8 },
    animate: [{ param: "intensity", from: 0, to: 0.5 }],
  },
  lightLeak: {
    text: "Washes warm light in from the edges, as light leaking into a film camera.",
    on: "shot",
    shot: WIDE,
    params: { evolution: 0.4 },
    animate: [{ param: "intensity", from: 0, to: 0.7 }],
  },
  fractalNoise: {
    text: "Blends a moving cloud of noise over the picture: mist, smoke or texture.",
    on: "shot",
    params: { blend: "screen", size: 140, contrast: 1.6, evolution: 0.5 },
    animate: [{ param: "opacity", from: 0, to: 0.6 }],
  },
  directionalBlur: {
    text: "Smears the picture along one direction, as fast motion does. For a radial blur, use `zoomBlur`.",
    on: "shot",
    shot: ESPRESSO,
    animate: [{ param: "length", from: 0, to: 40 }],
  },
  bokehBlur: {
    text: "Throws the picture out of focus as a lens does, its highlights blooming into discs.",
    on: "shot",
    shot: ESPRESSO,
    params: { highlights: 0.8 },
    animate: [{ param: "radius", from: 0, to: 16 }],
  },
  ripple: {
    text: "Sends rings out from a point across the picture, as ripples on water.",
    on: "shot",
    params: { wavelength: 48, speed: 80 },
    animate: [{ param: "amplitude", from: 0, to: 6 }],
  },
  twirl: {
    text: "Turns the middle of the picture about a point, less and less toward the edge of its reach.",
    on: "shot",
    shot: RED,
    params: { radius: 220 },
    animate: [{ param: "angle", from: 0, to: 180 }],
  },
  bulge: {
    text: "Swells the picture around a point, as through a lens, or pinches it inward.",
    on: "shot",
    shot: RED,
    params: { radius: 170 },
    animate: [{ param: "amount", from: 0, to: 0.7 }],
  },
  waveWarp: {
    text: "Bends the picture in travelling waves, as a flag or a heat haze.",
    on: "shot",
    shot: WIDE,
    params: { wavelength: 90, speed: 60 },
    animate: [{ param: "amplitude", from: 0, to: 8 }],
  },
  displacementMap: {
    text: "Moves the picture's pixels by the colours of a map image: glass, water or heat.",
    on: "shot",
    params: { src: "asset:ripples" },
    animate: [
      { param: "x", from: 0, to: 14 },
      { param: "y", from: 0, to: 14 },
    ],
  },
  mirror: {
    text: "Reflects one side of the picture onto the other.",
    on: "shot",
    shot: WIDE,
    animate: [{ param: "position", from: 1, to: 0.5 }],
  },
  kaleidoscope: {
    text: "Repeats a wedge of the picture around a point, mirrored, as a kaleidoscope does.",
    on: "shot",
    shot: RED,
    params: { segments: 8 },
    animate: [{ param: "angle", from: 0, to: 45 }],
  },
  posterize: {
    text: "Cuts each channel's tones into a few flat bands, as a screen print.",
    on: "shot",
    shot: RED,
    animate: [{ param: "levels", from: 64, to: 4 }],
  },
  emboss: {
    text: "Lights the picture's brightness as a raised relief, from one side.",
    on: "shot",
    shot: ESPRESSO,
    params: { distance: 3 },
    animate: [{ param: "strength", from: 0, to: 6 }],
  },
  findEdges: {
    text: "Keeps only the picture's outlines, light on black or dark on white.",
    on: "shot",
    params: { strength: 3 },
    animate: [{ param: "amount", from: 0, to: 1 }],
  },
  tiles: {
    text: "Lays the picture out as square tiles with grout between them.",
    on: "shot",
    shot: RED,
    params: { color: "#20160f" },
    animate: [
      { param: "size", from: 1, to: 24 },
      { param: "gap", from: 0, to: 3 },
    ],
  },
  tiltShift: {
    text: "Keeps a band of the picture sharp and blurs the rest, so a scene reads as a miniature.",
    on: "shot",
    shot: RED,
    params: { center: [0.5, 0.6], width: 50, feather: 90 },
    animate: [{ param: "radius", from: 0, to: 9 }],
  },
  sharpen: {
    text: "Sharpens the picture's edges and detail, by an unsharp mask.",
    on: "shot",
    shot: RED,
    params: { radius: 2 },
    animate: [{ param: "strength", from: 0, to: 2 }],
  },
  lensDistortion: {
    text: "Bends the picture as a lens does: a barrel's bulge, or a pincushion's pinch.",
    on: "shot",
    shot: RED,
    animate: [{ param: "amount", from: 0, to: 0.6 }],
  },
  turbulentDisplace: {
    text: "Pushes the picture about with churning noise, as through water or hot air.",
    on: "shot",
    shot: RED,
    params: { size: 90, evolution: 0.8 },
    animate: [{ param: "amplitude", from: 0, to: 26 }],
  },
  polarCoordinates: {
    text: "Wraps the picture round the frame's centre, or unwraps a circle into a strip.",
    on: "shot",
    shot: RED,
    animate: [{ param: "amount", from: 0, to: 1 }],
  },
  offset: {
    text: "Moves the picture, what leaves one edge coming back in at the other.",
    on: "shot",
    shot: RED,
    animate: [
      { param: "x", from: 0, to: 320 },
      { param: "y", from: 0, to: 90 },
    ],
  },
  glitch: {
    text: "Breaks the picture up as a failing digital signal does: bands slide, blocks jump, colours split.",
    on: "shot",
    shot: RED,
    params: { blockSize: 14 },
    animate: [{ param: "amount", from: 0, to: 0.85 }],
  },
  vhs: {
    text: "Plays the picture as a worn tape: smeared colour, wobbling lines, a tracking band and snow.",
    on: "shot",
    shot: RED,
    animate: [
      { param: "amount", from: 0, to: 0.8 },
      { param: "tracking", from: 0, to: 0.8 },
      { param: "noise", from: 0, to: 0.5 },
    ],
  },
  threshold: {
    text: "Cuts the picture to two colours, by brightness.",
    on: "shot",
    shot: RED,
    params: { level: 0.42, dark: "#20160f", light: "#f4efe6" },
    animate: [{ param: "amount", from: 0, to: 1 }],
  },
  dither: {
    text: "Cuts each channel to a few levels and mixes them in a pattern, as early computer graphics did.",
    on: "shot",
    shot: RED,
    params: { size: 2 },
    animate: [{ param: "levels", from: 64, to: 2 }],
  },
  oilPaint: {
    text: "Smooths the picture into flat strokes with crisp edges, as oil paint.",
    on: "shot",
    shot: RED,
    animate: [{ param: "radius", from: 0, to: 7 }],
  },
  bloom: {
    text: "Spreads the picture's highlights into a soft haze. For a halo around a title or a shape, use `glow`.",
    on: "shot",
    shot: RED,
    params: { threshold: 0.7, radius: 14 },
    animate: [{ param: "intensity", from: 0, to: 1.6 }],
  },
  lightRays: {
    text: "Draws the picture's highlights out into shafts of light from a point.",
    on: "shot",
    shot: RED,
    params: { center: [0.85, 0.1], threshold: 0.7 },
    animate: [{ param: "intensity", from: 0, to: 2.2 }],
  },
};

export const TRANSITION_TEXT: Readonly<Record<keyof typeof TRANSITIONS, string>> = {
  crossfade: "Fades one clip into the next.",
  dipToBlack: "Fades out to black, then in to the next clip.",
  dipToWhite: "Fades out to white, then in to the next clip.",
  wipe: "Wipes the next clip over the first, edge first.",
  slide: "Slides the next clip in over the first.",
  push: "Pushes the first clip out as the next comes in.",
  iris: "Opens the next clip through a growing circle, polygon or star.",
  clockWipe: "Sweeps the next clip in around a centre, like a clock hand.",
  blinds: "Opens the next clip through turning slats.",
  filmBurn: "Burns through the film into the next clip.",
  pixelDissolve: "Dissolves into the next clip square by square.",
  zoom: "Zooms through the first clip into the next, smearing along the zoom.",
};

/** A value as TypeScript writes it. */
function literal(v: Value | Readonly<Record<string, Value>>): string {
  if (Array.isArray(v)) return `[${v.map((x: Value) => literal(x)).join(", ")}]`;
  if (typeof v === "object")
    return `{ ${Object.entries(v)
      .map(([k, x]) => `${k}: ${literal(x)}`)
      .join(", ")} }`;
  return JSON.stringify(v);
}

/** The effect as an entry of `effects`: its type, its params, and each animated param as keys. */
function effectEntry(name: string, demo: EffectDemo): string {
  const animated = new Set((demo.animate ?? []).map((a) => a.param));
  const fields = [
    `type: "${name}"`,
    ...Object.entries(demo.params ?? {})
      .filter(([k]) => !animated.has(k))
      .map(([k, v]) => `${k}: ${literal(v)}`),
    ...(demo.animate ?? []).map(
      (a) =>
        `${a.param}: [{ at: 0.5, value: ${literal(a.from)}, easing: "easeInOut" }, { at: 1.5, value: ${literal(a.to)} }]`,
    ),
  ];
  return `{ ${fields.join(", ")} }`;
}

/** A clip of the shot, with `effects` when it has some. */
const shot = (id: string, src: string, from: number, effects: readonly string[]): string[] => [
  `        <Clip id="${id}" src="asset:${src}" in={${from}} out={${from + EXAMPLE_SECONDS}} fit="cover"${
    effects.length > 0 ? ` effects={[${effects.join(", ")}]}` : ""
  } />`,
];

/** The whole file a built-in effect's demo renders, unformatted (the generator formats it as the repository does). */
export function effectExample(name: keyof typeof EFFECTS): string {
  const demo = EFFECT_DEMOS[name];
  const look = [effectEntry(name, demo)];
  const tracks: string[] = [];
  const own = demo.shot ?? SHOT;
  if (demo.on === "shot")
    tracks.push('      <Track id="main">', ...shot("shot", own.src, own.in, look), "      </Track>");
  if (demo.on === "key")
    tracks.push(
      '      <Track id="main">',
      ...shot("shot", WIDE.src, WIDE.in, []),
      "      </Track>",
      '      <Track id="keyed">',
      ...shot("greenscreen", "greenscreen", 0, look),
      "      </Track>",
    );
  if (demo.on === "pin")
    tracks.push(
      '      <Track id="main">',
      ...shot("backdrop", WIDE.src, WIDE.in, []),
      "      </Track>",
      '      <Track id="pinned">',
      ...shot("shot", SHOT.src, SHOT.in, look),
      "      </Track>",
    );
  if (demo.on === "title")
    tracks.push(
      '      <Track id="main">',
      // The shot behind the word is defocused and darkened, as a title card's would be, so the look reads on its own.
      ...shot("backdrop", ESPRESSO.src, 10, ['{ type: "blur", radius: 10 }', '{ type: "brightness", amount: -0.35 }']),
      "      </Track>",
      '      <Track id="text" layout="free">',
      `        <Title id="word" start={0} duration={${EXAMPLE_SECONDS}} style={{ size: 128, color: "#e8a33d" }} effects={[${look.join(", ")}]}>`,
      "          Crema",
      "        </Title>",
      "      </Track>",
    );
  const imports = ["Clip", "Composition", ...(demo.on === "title" ? ["Title"] : []), "Track"];
  return [
    `import { ${imports.join(", ")} } from "@uberscene/kit";`,
    "",
    `// ${name}: ${demo.text.replace(/`/g, "")}`,
    "export default function Video() {",
    "  return (",
    `    <Composition fps={30} width={${EXAMPLE_WIDTH}} height={${EXAMPLE_HEIGHT}}>`,
    ...tracks,
    "    </Composition>",
    "  );",
    "}",
    "",
  ].join("\n");
}

/** The whole file a built-in transition's demo renders: one coffee shot into another, at the transition's defaults. */
export function transitionExample(name: keyof typeof TRANSITIONS): string {
  const [first, next] = PAIRS[Object.keys(TRANSITION_TEXT).indexOf(name) % PAIRS.length] as readonly [Shot, Shot];
  return [
    'import { Clip, Composition, Track, Transition } from "@uberscene/kit";',
    "",
    `// ${name}: ${TRANSITION_TEXT[name]}`,
    "export default function Video() {",
    "  return (",
    `    <Composition fps={30} width={${EXAMPLE_WIDTH}} height={${EXAMPLE_HEIGHT}}>`,
    '      <Track id="main">',
    `        <Clip id="first" src="asset:${first.src}" in={${first.in}} out={${first.in + 2}} fit="cover" />`,
    `        <Transition id="change" type="${name}" duration={1} />`,
    `        <Clip id="next" src="asset:${next.src}" in={${next.in}} out={${next.in + 2}} fit="cover" />`,
    "      </Track>",
    "    </Composition>",
    "  );",
    "}",
    "",
  ].join("\n");
}

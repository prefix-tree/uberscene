// LIFTOFF's footage, from Wikimedia Commons: launches filmed by NASA and the U.S. Space Force (public domain), and by
// people at the launch sites (CC BY 3.0). Each asset is a stretch of one original, `from` and `to` in its seconds.
// `local` is a clip supplied by hand: put it in media/ as <id>.webm. The cues are made by UberScene's sound kit.

/** A stretch of a file on Commons, or a clip supplied by hand. */
export interface Source {
  /** The asset id the film uses. */
  readonly id: string;
  /** The file's name on Commons, or `local`. */
  readonly file: string;
  readonly from: number;
  readonly to: number;
  readonly what: string;
}

export const FOOTAGE: readonly Source[] = [
  {
    id: "roman",
    file: "Nancy Grace Roman Space Telescope High Speed Footage (KSC-20260830-MH-CSH01-0001-Roman Space Telescope Launch High Speed Footage).webm",
    from: 18,
    to: 42,
    what: "a Falcon Heavy lighting at sunrise, high speed; the engines light at 11.9 s",
  },
  {
    id: "heavy-lift",
    file: "Falcon Heavy test flight.webm",
    from: 76,
    to: 92,
    what: "the first Falcon Heavy clearing the tower",
  },
  {
    id: "heavy-climb",
    file: "Falcon Heavy test flight.webm",
    from: 126,
    to: 162,
    what: "the first Falcon Heavy climbing, then its side boosters separating (22–30 s)",
  },
  {
    id: "heavy-land",
    file: "Falcon Heavy test flight.webm",
    from: 212,
    to: 236,
    what: "the two side boosters landing side by side",
  },
  {
    id: "helo",
    file: "NASA's SpaceX Crew-11 Isolated Launch View - Helicopter 4K 60fps (KSC-20250801-MH-MTD01-0001-SpaceX Crew 11 Isolated Launch View Helo 4K 60fps-M14833).webm",
    from: 11,
    to: 49,
    what: "Crew-11's Falcon 9 lifting off and climbing, from a helicopter",
  },
  {
    id: "causeway",
    file: "SpaceX Crew-13 High Speed Launch Footage From NASA Causeway (KSC-20261001-MH-CSH02-0001-CCP SpaceX Crew 13 High Speed Launch Footage Causeway-WON M26153).webm",
    from: 15,
    to: 45,
    what: "Crew-13's Falcon 9 lighting and clearing the tower, high speed, from the causeway",
  },
  {
    id: "flight5",
    file: "SpaceX Starship integrated flight test -5 - launch and catch - 13 October 2024.webm",
    from: 5,
    to: 45,
    what: "Starship's fifth flight lifting off, and its booster coming home to the tower (28–38 s)",
  },
  {
    id: "ift3",
    file: "Starship IFT-3 Liftoff.webm",
    from: 60,
    to: 104,
    what: "Starship's third flight climbing, close, at half speed",
  },
  {
    id: "starlink",
    file: "Falcon 9 - Starlink 10-31 Launch (1007898).webm",
    from: 8,
    to: 46,
    what: "a Falcon 9 lifting off at night, then its streak up the sky",
  },
  {
    id: "catch",
    file: "local",
    from: 0,
    to: 15.7,
    what: "a Super Heavy booster caught by the tower's arms, vertical",
  },
];

/** The cues: sounds from UberScene's sound kit (`uberscene sound` lists them), by name and seed. */
export const CUES: readonly { id: string; sound: string; seed?: number }[] = [
  { id: "whoosh", sound: "whoosh" },
  { id: "hit", sound: "hit" },
  { id: "boom", sound: "boom" },
];

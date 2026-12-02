// LIFTOFF's footage: SpaceX's Falcon Heavy from Wikimedia Commons (NASA's films, public domain), each asset a stretch of
// one original, `from` and `to` in its seconds; and two vertical clips of Starship's booster coming home, `local`:
// supplied by hand, as media/<id>.webm (the liftoff film's copies are taken when they are there). The cues are made by
// UberScene's sound kit.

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
    id: "return",
    file: "local",
    from: 0,
    to: 60,
    what: "a Super Heavy booster coming back from launch to the tower, vertical",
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

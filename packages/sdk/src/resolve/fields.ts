// What every placement has, whatever its kind and whether its props parsed: the fields the resolver writes. The
// placement itself is typed by its kind (`Placement`, in resolve.ts, is `Parsed<K> | Unparsed`); these are the shared
// fields those types are made from, and what the resolver builds a placement as. Not exported from the package.
import type { Kind, TextRun, ThemeOrigin, TimeRange } from "@uberscene/kit/schema";

import type { ResolveError } from "./errors";
import type { PlacementSource } from "./resolve";
import type { Editable, LayerInterior } from "./tree";

export interface PlacementFields {
  readonly id: string;
  readonly kind: Kind;
  readonly track: string | null;
  readonly parent: string | null;
  readonly children: readonly string[];
  /** Where it plays on the timeline, as exact `Time`s (decisions 0044, 0045). For seconds, `range.start.toSeconds()`. */
  readonly range: TimeRange;
  readonly source?: PlacementSource;
  /**
   * Whether `props` are what the kind's schema parsed: every prop of its type, every default filled. A prop the
   * schema refuses is reported and left out, a refused key inside an object first (`style.size`) and the whole prop
   * if that is not enough, so this is false only when what is left still does not parse: a prop the element cannot
   * do without is missing or wrong. Such an element keeps its row and its errors and is not drawn.
   */
  readonly parsed: boolean;
  /** Schema-parsed props with defaults applied, after patches. The props as written when `parsed` is false. */
  readonly props: Readonly<Record<string, unknown>>;
  readonly editable: Editable;
  readonly lockedProps: readonly string[];
  /** Prop → `schema` key; editable, but the fold writes the value into `defaults` rather than the element. */
  readonly boundProps: Readonly<Record<string, string>>;
  readonly errors: readonly ResolveError[];
  /** For transitions between siblings: the two clips. */
  readonly between?: readonly [string, string];
  /** A Layer's handles: the component inside it and its current props. */
  readonly interior?: LayerInterior;
  /** Props the theme supplied, by dot path: `$primary`, `style:h1`, `motion` or `theme`. Absent when none did. */
  readonly themed?: Readonly<Record<string, ThemeOrigin>>;
  /** The words written inside it, for a kind whose content is words (a title); absent on every other. */
  readonly text?: string;
  /** The stretches of `text` its `<Mark>`s draw their own way, where there is `text`. */
  readonly runs?: readonly TextRun[];
}

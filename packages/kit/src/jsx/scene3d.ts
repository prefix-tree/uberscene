// A 3D scene is a media source whose frames are computed: a plain JavaScript module that a clip plays like footage,
// `<Clip src={crossing} />`. The module builds a three.js scene once and stages it with plain data, so the timeline
// needs no 3D vocabulary and the editor's viewport rewrites one literal in one file. The kit does not depend on
// three.js: it knows the module's shape and evaluates its staging, which is plain numbers.

import { z } from "zod";

import { parseColor } from "../color";
import { type CurveKey, curveAt, ease } from "../easing";

/** One staged value: a constant, or keys over scene time. A key's `at` may name a time the clip hands in (`times`). */
export type StageValue = unknown;

/**
 * What a scene stages: objects by name, each a set of channels; `camera` is the camera; an entry with a `type` from
 * `LIGHT_TYPES` is a light the engine makes.
 */
export type Stage = Readonly<Record<string, Readonly<Record<string, StageValue>>>>;

// biome-ignore-start lint/suspicious/noExplicitAny: the kit does not depend on three; its objects are any here.
/** What `build` gets, once. */
export interface SceneBuildArgs {
  readonly THREE: any;
  readonly scene: any;
  readonly camera: any;
  /** The frame's size in pixels. */
  readonly width: number;
  readonly height: number;
}

/** What `sample` gets on every frame. */
export interface SceneSampleArgs {
  readonly THREE: any;
  readonly camera: any;
  /** What `build` returned. */
  readonly objects: Readonly<Record<string, any>>;
  /** The stage at this time, evaluated: each object's channels as plain values. */
  readonly stage: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  /** The named times the clip handed in, in scene seconds. */
  readonly times: Readonly<Record<string, number>>;
}
// biome-ignore-end lint/suspicious/noExplicitAny: end of the three.js types.

/**
 * A scene module's exports. `length` is its own time in seconds; `stage` is where things stand and how they move;
 * `build` makes the three.js objects once and returns the ones `stage` names; `sample`, when there is one, sets what
 * the module computes at a time (a walk cycle, say) from its arguments only, never from the frame before.
 */
export interface Scene {
  readonly length: number;
  readonly stage: Stage;
  // biome-ignore lint/suspicious/noExplicitAny: three.js objects, by name.
  readonly build: (args: SceneBuildArgs) => Readonly<Record<string, any>>;
  readonly sample?: (seconds: number, args: SceneSampleArgs) => void;
}

/** Whether a value is a scene module: what `import * as crossing from "./crossing.scene.js"` gives. */
export function isScene(value: unknown): value is Scene {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Partial<Scene>;
  return typeof v.length === "number" && typeof v.build === "function" && typeof v.stage === "object";
}

interface StageKey {
  readonly at: number | string;
  readonly value: unknown;
  readonly easing?: string;
}

/** Whether a staged value is a list of keys. */
function isStageKeys(v: unknown): v is readonly StageKey[] {
  return (
    Array.isArray(v) &&
    v.length > 0 &&
    v.every((k) => typeof k === "object" && k !== null && !Array.isArray(k) && "at" in k && "value" in k)
  );
}

/** A key's time in scene seconds: its number, or the named time the clip handed in (NaN when it handed in none). */
function keyTime(at: number | string, times: Readonly<Record<string, number>>): number {
  return typeof at === "number" ? at : (times[at] ?? Number.NaN);
}

/**
 * The value of one staged channel at scene time `t`: a constant as it is, keys on their curve. Keys on a `color`
 * channel blend as colours, through OKLab (`blend: "color"`); `stageAt` passes it for that channel.
 */
export function stageValueAt(
  v: StageValue,
  t: number,
  times: Readonly<Record<string, number>> = {},
  blend: "number" | "color" = "number",
): unknown {
  if (!isStageKeys(v)) return v;
  const keys: CurveKey[] = v
    .map((k) => ({ at: keyTime(k.at, times), value: k.value, easing: k.easing }))
    .filter((k) => Number.isFinite(k.at))
    .sort((a, b) => a.at - b.at);
  return curveAt(keys, t, ease, blend);
}

/** The whole stage at scene time `t`, every channel evaluated. */
export function stageAt(
  stage: Stage,
  t: number,
  times: Readonly<Record<string, number>> = {},
): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const [name, channels] of Object.entries(stage)) {
    const now: Record<string, unknown> = {};
    for (const [channel, value] of Object.entries(channels))
      now[channel] = stageValueAt(value, t, times, channel === "color" ? "color" : "number");
    out[name] = now;
  }
  return out;
}

/** The names a stage's keys use for their times, so a resolver can say which ones a clip does not hand in. */
export function stageTimeNames(stage: Stage): string[] {
  const names = new Set<string>();
  for (const channels of Object.values(stage))
    for (const value of Object.values(channels))
      if (isStageKeys(value)) for (const k of value) if (typeof k.at === "string") names.add(k.at);
  return [...names];
}

/**
 * The vertical field of view, in degrees, of a lens of `focal` millimetres on a full-frame sensor (24 mm tall): what
 * a camera's `lens` channel means.
 */
export function lensFov(focal: number): number {
  return (2 * Math.atan(24 / (2 * focal)) * 180) / Math.PI;
}

// Lights. A stage entry whose `type` is one of these is a light: the engine makes it after `build`, names it by the
// entry, and sets its channels on every frame, so a light moves and keys like any other staged value.

/** The kinds of light a stage entry may be. */
export const LIGHT_TYPES = ["ambient", "directional", "point", "spot"] as const;

/** A kind of light a stage entry may be. */
export type LightType = (typeof LIGHT_TYPES)[number];

/** A channel's value as a constant, or keys of that value. */
function staged<T extends z.ZodType>(value: T) {
  const key = z.strictObject({ at: z.union([z.number(), z.string()]), value, easing: z.string().optional() });
  return z.union([value, z.array(key).min(1)]);
}

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const colorValue = z.string().refine((s) => parseColor(s) !== null, { message: "not a colour" });

const lightBase = {
  /** The light's colour, as CSS writes it ("#ffcc88", "orange"). Keys blend through OKLab. White by default. */
  color: staged(colorValue).optional(),
  /** How strong the light is, 0 for off. 1 by default. */
  intensity: staged(z.number().min(0)).optional(),
  /** Whether the light shines. */
  visible: staged(z.boolean()).optional(),
};
const placed = {
  /** Where the light is, in metres, y up. */
  position: staged(vec3).optional(),
};
const aimed = {
  /** The point the light shines toward, in metres. The origin by default. */
  lookAt: staged(vec3).optional(),
};
const reach = {
  /** How far the light reaches, in metres; 0 for no limit. */
  distance: staged(z.number().min(0)).optional(),
  /** How fast the light dims over its distance; 2 is physically right. */
  decay: staged(z.number().min(0)).optional(),
};

/** The channels of each kind of light. */
export const LIGHT_SCHEMAS = {
  /** Light from everywhere at once, with no direction: lifts the shadows evenly. */
  ambient: z.strictObject({ type: z.literal("ambient"), ...lightBase }),
  /** Parallel light from far away, like the sun: shines from `position` toward `lookAt`. */
  directional: z.strictObject({ type: z.literal("directional"), ...lightBase, ...placed, ...aimed }),
  /** A bulb: shines every way from `position`, dimming over `distance`. */
  point: z.strictObject({ type: z.literal("point"), ...lightBase, ...placed, ...reach }),
  /** A cone of light from `position` toward `lookAt`. */
  spot: z.strictObject({
    type: z.literal("spot"),
    ...lightBase,
    ...placed,
    ...aimed,
    ...reach,
    /** Half the cone's opening, in degrees, up to 90. */
    angle: staged(z.number().gt(0).max(90)).optional(),
    /** How soft the cone's edge is, from 0 (hard) to 1. */
    penumbra: staged(z.number().min(0).max(1)).optional(),
  }),
} as const;

/** Whether a stage entry is a light: it has a `type`. */
export function isLightEntry(entry: Readonly<Record<string, StageValue>> | undefined): boolean {
  return typeof entry === "object" && entry !== null && "type" in entry;
}

/** What is wrong with one of a stage's lights: the entry, the channel when it is one, and what to do. */
export interface LightProblem {
  readonly light: string;
  readonly channel?: string;
  readonly message: string;
}

/** What is wrong with the stage's lights, each said with its fix. Entries without a `type` are not lights. */
export function lightProblems(stage: Stage): LightProblem[] {
  const out: LightProblem[] = [];
  for (const [light, entry] of Object.entries(stage)) {
    if (!isLightEntry(entry)) continue;
    const type = entry.type;
    const kinds = LIGHT_TYPES.map((k) => `"${k}"`).join(", ");
    if (light === "camera") {
      out.push({ light, message: `"camera" is the camera, not a light; give the light another name` });
      continue;
    }
    if (isStageKeys(type)) {
      out.push({ light, channel: "type", message: `a light's type is constant; write one of ${kinds}, not keys` });
      continue;
    }
    if (typeof type !== "string" || !(LIGHT_TYPES as readonly string[]).includes(type)) {
      out.push({ light, channel: "type", message: `no light type ${JSON.stringify(type)}; use one of ${kinds}` });
      continue;
    }
    const schema = LIGHT_SCHEMAS[type as LightType];
    const takes = Object.keys(schema.shape);
    for (const channel of Object.keys(entry))
      if (!takes.includes(channel))
        out.push({
          light,
          channel,
          message: `${type === "ambient" ? "an" : "a"} ${type} light has no "${channel}"; it takes ${takes.filter((c) => c !== "type").join(", ")}`,
        });
    for (const channel of takes) {
      if (channel === "type" || !(channel in entry)) continue;
      const result = schema.shape[channel as keyof typeof schema.shape].safeParse(entry[channel]);
      if (!result.success)
        out.push({ light, channel, message: `${light}.${channel} ${expected(channel)}, or keys of one` });
    }
  }
  return out;
}

/** What a light's channel holds, said for an error. */
function expected(channel: string): string {
  switch (channel) {
    case "color":
      return 'is a colour as CSS writes it ("#ffcc88")';
    case "position":
    case "lookAt":
      return "is a point [x, y, z] in metres";
    case "visible":
      return "is true or false";
    case "angle":
      return "is degrees above 0, up to 90";
    case "penumbra":
      return "is a number from 0 to 1";
    default:
      return "is a number, 0 or more";
  }
}

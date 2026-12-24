import type { ActionInput, ActionType } from "@uberscene/sdk";

/** Stubs: specified, validated, not yet applied. */
export const STUBS: readonly ActionType[] = [];

const clipSpec = { id: "new1", kind: "clip", props: { id: "new1", src: "asset:city", in: 0, out: 2 } } as const;

/** Actions whose effect lives outside the resolved state (a bake mark); the round trip only checks they run and undo. */
export const NO_STATE_CHANGE: readonly ActionType[] = ["source/bake", "source/unroll"];

/**
 * A file of its own for an action the sample has nothing to apply to, run with the sample's manifest: `source/unroll`
 * needs an element a `.map` over an `as const` list makes.
 */
export const OWN_FILE: Partial<Record<ActionType, string>> = {
  "source/unroll": `import { Clip, Composition, Track } from "@uberscene/kit";

const SHOTS = [
  { id: "a", at: 1 },
  { id: "b", at: 3 },
] as const;

export default function Video() {
  return (
    <Composition fps={30} width={1920} height={1080}>
      <Track id="main">
        {SHOTS.map((s) => (
          <Clip key={s.id} id={\`shot-\${s.id}\`} src="asset:city" in={s.at} duration={2} />
        ))}
      </Track>
    </Composition>
  );
}
`,
};

export interface Case {
  readonly input: ActionInput;
  readonly setup?: readonly ActionInput[];
}

/** Actions that need the fixture prepared first, e.g. a gap removed so two clips meet. */
export const SETUP: Partial<Record<ActionType, readonly ActionInput[]>> = {
  "clip/slide": [
    { type: "element/remove", params: { id: "g1" } },
    { type: "transition/remove", params: { transitionId: "x1" } },
  ],
  "clip/roll": [{ type: "transition/remove", params: { transitionId: "x1" } }],
  "camera/update": [{ type: "camera/add", params: { cameraId: "cam", tracks: ["main", "overlays"] } }],
  "camera/remove": [{ type: "camera/add", params: { cameraId: "cam", tracks: ["main", "overlays"] } }],
  "camera/setPush": [{ type: "camera/add", params: { cameraId: "cam", tracks: ["main", "overlays"] } }],
  "camera/bakePush": [
    { type: "camera/add", params: { cameraId: "cam", tracks: ["main", "overlays"], push: { on: ["t1"] } } },
  ],
  "track/consolidate": [{ type: "clip/move", params: { id: "a1", place: { start: 2 } } }],
  "slide/remove": [
    { type: "slide/add", params: { slideId: "page1" } },
    { type: "slide/add", params: { slideId: "page2", duration: 2 } },
    { type: "track/add", params: { trackId: "page2-words", slide: "page2", layout: "free" } },
  ],
  "slide/reorder": [
    { type: "slide/add", params: { slideId: "page1" } },
    { type: "slide/add", params: { slideId: "page2", duration: 2 } },
  ],
  "clip/merge": [{ type: "clip/split", params: { id: "c3", at: 11, newId: "c3_b" } }],
  "effect/setOrder": [{ type: "effect/add", params: { id: "c1", effect: { type: "sepia" }, index: 0 } }],
};

/** One sample action per registered type, against fixtures/sample.tsx. */
export const CASES: Record<ActionType, ActionInput> = {
  "composition/updateSettings": { type: "composition/updateSettings", params: { fps: 25 } },
  "composition/setBackground": { type: "composition/setBackground", params: { type: "blur" } },
  "composition/setProps": { type: "composition/setProps", params: { defaults: { title: "New", accent: "#000000" } } },
  "composition/setTheme": {
    type: "composition/setTheme",
    params: { theme: { extends: "paper", palette: { primary: "#0055ff" } } },
  },
  "theme/setToken": { type: "theme/setToken", params: { token: "$primary", value: "#ff5a1f" } },
  "font/use": { type: "font/use", params: { role: "heading", family: "Bebas Neue" } },
  "batch/apply": {
    type: "batch/apply",
    params: {
      actions: [
        { type: "clip/trim", params: { id: "c2", edge: "out", value: 4.5 } },
        { type: "audio/setVolume", params: { id: "a1", volume: 0.3 } },
      ],
    },
  },

  "track/add": {
    type: "track/add",
    params: { trackId: "extra", position: 1, layout: "free", role: "effects", name: "Extra" },
  },
  "track/remove": { type: "track/remove", params: { trackId: "music" } },
  "track/restore": {
    type: "track/restore",
    params: {
      trackId: "restored",
      node: {
        id: "restored",
        kind: "track",
        props: { id: "restored", layout: "free" },
        children: [{ id: "rc1", kind: "clip", props: { id: "rc1", src: "asset:city", start: 1, in: 0, out: 2 } }],
      },
      position: 0,
    },
  },
  "track/duplicate": {
    type: "track/duplicate",
    params: { sourceTrackId: "main", trackId: "main2", idMap: { c1: "c1x" } },
  },
  "track/rename": { type: "track/rename", params: { trackId: "main", name: "Primary" } },
  "track/reorder": { type: "track/reorder", params: { trackId: "music", position: 0 } },
  "track/setFlag": { type: "track/setFlag", params: { trackId: "overlays", flag: "muted", value: true } },
  "track/setLayout": { type: "track/setLayout", params: { trackId: "main", layout: "free" } },
  "track/setGroup": { type: "track/setGroup", params: { trackId: "overlays", group: "g" } },
  "track/consolidate": { type: "track/consolidate", params: { trackId: "music" } },
  "track/restorePositions": {
    type: "track/restorePositions",
    params: { trackId: "music", positions: [{ id: "a1", start: 1 }] },
  },

  "clip/add": {
    type: "clip/add",
    params: { id: "new1", trackId: "main", src: "asset:city", place: { after: "c2" }, in: 0, out: 2 },
  },
  "element/remove": { type: "element/remove", params: { id: "c2" } },
  "element/restore": {
    type: "element/restore",
    params: { id: "new1", node: clipSpec, trackId: "main", place: { after: null } },
  },
  "clip/rippleDelete": { type: "clip/rippleDelete", params: { id: "a1" } },
  "clip/rippleRestore": {
    type: "clip/rippleRestore",
    params: {
      id: "new1",
      node: { ...clipSpec, props: { ...clipSpec.props, start: 3 } },
      trackId: "music",
      place: { start: 3 },
      affected: [],
    },
  },
  "clip/move": { type: "clip/move", params: { id: "c3", place: { after: "n1" } } },
  "clip/trim": { type: "clip/trim", params: { id: "c2", edge: "out", value: 4.4 } },
  "clip/rippleTrim": { type: "clip/rippleTrim", params: { id: "c2", edge: "out", value: 4.4 } },
  "clip/split": { type: "clip/split", params: { id: "c3", at: 11, newId: "c3_b" } },
  "clip/merge": {
    type: "clip/merge",
    params: {
      id: "c3",
      rightId: "c3_b",
      original: {
        id: "c3",
        kind: "clip",
        props: { id: "c3", src: "asset:interview", in: "shot:2", out: "shot:2.end", speed: 1.2 },
      },
    },
  },
  "clip/slip": { type: "clip/slip", params: { id: "c3", delta: 1 } },
  "clip/slide": { type: "clip/slide", params: { id: "c2", delta: 0.2 } },
  "clip/roll": { type: "clip/roll", params: { leftId: "c1", rightId: "c2", delta: 0.2 } },
  "clip/trimToPlayhead": { type: "clip/trimToPlayhead", params: { id: "c3", at: 11, edge: "in" } },
  "clip/restoreTiming": { type: "clip/restoreTiming", params: { id: "c2", duration: 3 } },
  "clip/closeGapBefore": { type: "clip/closeGapBefore", params: { id: "c3" } },
  "clip/setSpeed": { type: "clip/setSpeed", params: { id: "c3", speed: 2 } },
  "clip/setReverse": { type: "clip/setReverse", params: { id: "c3", value: true } },
  "clip/setBlend": { type: "clip/setBlend", params: { id: "c2", mode: "screen", opacity: 0.8 } },
  "clip/setFit": { type: "clip/setFit", params: { id: "c2", value: "contain" } },
  "clip/setSource": { type: "clip/setSource", params: { id: "c2", src: "asset:interview" } },
  "clip/setAnchor": { type: "clip/setAnchor", params: { id: "s1", anchor: "c3", offset: 0.5 } },

  "freeze/setAll": { type: "freeze/setAll", params: { id: "c2", freezes: [{ start: 1, duration: 0.25, source: 2 }] } },
  "transform/update": {
    type: "transform/update",
    params: { id: "c2", transform: { scale: 1.2 } },
  },
  "box/update": { type: "box/update", params: { id: "c2", box: { x: 970, y: 540, origin: "center" } } },

  "effect/add": { type: "effect/add", params: { id: "c3", effect: { type: "grain", amount: 0.2 }, index: 0 } },
  "effect/remove": { type: "effect/remove", params: { id: "c1", index: 0 } },
  "effect/update": { type: "effect/update", params: { id: "c1", index: 0, params: { radius: 9 } } },
  "effect/toggle": { type: "effect/toggle", params: { id: "c1", index: 0, enabled: false } },
  "effect/setOrder": { type: "effect/setOrder", params: { id: "c1", order: [2, 0, 1] } },
  "effect/setStack": { type: "effect/setStack", params: { id: "c1", effects: [] } },

  "key/add": {
    type: "key/add",
    params: { id: "c2", path: "transform.scale.x", at: 1, value: 1.5, easing: "easeOutBack" },
  },
  "key/update": {
    type: "key/update",
    params: { id: "c1", path: "transform.opacity", at: 0.5, value: 0.9, easing: "hold" },
  },
  "key/move": { type: "key/move", params: { id: "c1", path: "transform.opacity", at: 0.5, to: 1 } },
  "key/remove": { type: "key/remove", params: { id: "c1", path: "transform.opacity", at: 0 } },
  "generator/set": {
    type: "generator/set",
    params: { id: "c3", path: "transform.rotation", generator: { type: "wiggle", amount: 2 } },
  },
  "key/setAll": {
    type: "key/setAll",
    params: {
      id: "c3",
      path: "volume",
      keys: [
        { at: 0, value: 0 },
        { at: 1, value: 1 },
      ],
    },
  },

  "transition/add": {
    type: "transition/add",
    params: { transitionId: "x9", between: ["c3", "n1"], type: "wipe", duration: 0.4, params: { direction: "right" } },
  },
  "transition/remove": { type: "transition/remove", params: { transitionId: "x1" } },
  "transition/restore": {
    type: "transition/restore",
    params: {
      transitionId: "x8",
      node: { id: "x8", kind: "transition", props: { id: "x8", type: "dipToBlack", duration: 0.3, params: {} } },
      trackId: "main",
      after: "c3",
    },
  },
  "transition/update": { type: "transition/update", params: { transitionId: "x1", type: "push", duration: 0.8 } },

  "audio/add": {
    type: "audio/add",
    params: { id: "bed2", trackId: "music", src: "asset:bed", place: { start: 2 }, in: 0, out: 4 },
  },
  "audio/setVolume": { type: "audio/setVolume", params: { id: "a1", volume: 0.5 } },
  "audio/setMuted": { type: "audio/setMuted", params: { id: "a1", value: true } },
  "audio/setFade": { type: "audio/setFade", params: { id: "a1", in: 1, out: 2 } },
  "audio/setDuck": { type: "audio/setDuck", params: { id: "a1", duck: { under: "overlays", to: 0.1 } } },

  "element/create": {
    type: "element/create",
    params: {
      id: "t9",
      kind: "title",
      trackId: "overlays",
      place: { anchor: "c2", offset: 1 },
      props: { duration: 2, style: { size: 40 } },
      text: "New title",
    },
  },
  "element/update": { type: "element/update", params: { id: "t1", props: { style: { size: 72 } } } },
  "text/setContent": { type: "text/setContent", params: { id: "t1", text: "Changed" } },
  "nested/extract": { type: "nested/extract", params: { id: "n1" } },

  "caption/import": {
    type: "caption/import",
    params: {
      captionsId: "cap",
      items: [{ id: "cp9", kind: "caption", props: { id: "cp9", start: 0, end: 1, text: "x" } }],
    },
  },
  "caption/add": {
    type: "caption/add",
    params: { captionsId: "cap", captionId: "cp3", start: 7, end: 8, text: "later" },
  },
  "caption/update": { type: "caption/update", params: { captionId: "cp2", text: "to the SHOW", end: 6.5 } },
  "caption/remove": { type: "caption/remove", params: { captionId: "cp1" } },
  "caption/restore": {
    type: "caption/restore",
    params: {
      captionsId: "cap",
      node: { id: "cp8", kind: "caption", props: { id: "cp8", start: 1, end: 2, text: "r" } },
      after: null,
    },
  },
  "caption/setStyle": { type: "caption/setStyle", params: { captionsId: "cap", style: { size: 50 } } },
  "caption/setAnimation": { type: "caption/setAnimation", params: { captionsId: "cap", animation: "typewriter" } },
  "caption/setAll": { type: "caption/setAll", params: { captionsId: "cap", nodes: [] } },

  "camera/add": { type: "camera/add", params: { cameraId: "cam", tracks: ["overlays", "main"], zoom: 1.2 } },
  "camera/update": { type: "camera/update", params: { cameraId: "cam", x: 120, zoom: 1.5 } },
  "camera/remove": { type: "camera/remove", params: { cameraId: "cam" } },
  "camera/setPush": { type: "camera/setPush", params: { cameraId: "cam", push: { on: ["t1"] } } },
  "camera/bakePush": { type: "camera/bakePush", params: { cameraId: "cam" } },

  "slide/add": { type: "slide/add", params: { slideId: "page1", duration: 2 } },
  "slide/remove": { type: "slide/remove", params: { slideId: "page2" } },
  "slide/reorder": { type: "slide/reorder", params: { slideId: "page2", position: 0 } },

  "marker/add": { type: "marker/add", params: { markerId: "m9", start: 5, label: "x" } },
  "marker/update": { type: "marker/update", params: { markerId: "m1", start: 3 } },
  "marker/remove": { type: "marker/remove", params: { markerId: "m1" } },
  "marker/restore": {
    type: "marker/restore",
    params: { node: { id: "m8", kind: "marker", props: { id: "m8", start: 1, label: "r" } }, after: null },
  },

  "mask/create": {
    type: "mask/create",
    params: { id: "mk9", parentId: "c2", props: { shape: { ellipse: { cx: 0.5, cy: 0.5, rx: 0.3, ry: 0.3 } } } },
  },
  "mask/update": { type: "mask/update", params: { id: "mk1", props: { feather: 30 } } },
  "mask/remove": { type: "mask/remove", params: { id: "mk1" } },
  "mask/restore": {
    type: "mask/restore",
    params: {
      id: "mk8",
      parentId: "c2",
      node: {
        id: "mk8",
        kind: "mask",
        props: {
          id: "mk8",
          shape: {
            polygon: [
              { x: 0, y: 0 },
              { x: 1, y: 0 },
              { x: 1, y: 1 },
            ],
          },
        },
      },
      after: null,
    },
  },
  "mask/setPath": {
    type: "mask/setPath",
    params: {
      id: "mk1",
      path: {
        points: [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
        closed: true,
      },
    },
  },

  "multicam/create": {
    type: "multicam/create",
    params: {
      id: "mc9",
      trackId: "music",
      place: { start: 0 },
      angles: [{ id: "an9", kind: "angle", props: { id: "an9", src: "asset:city" } }],
    },
  },
  "multicam/remove": { type: "multicam/remove", params: { id: "mc1" } },
  "multicam/restore": {
    type: "multicam/restore",
    params: {
      id: "mc8",
      node: {
        id: "mc8",
        kind: "multicam",
        props: { id: "mc8" },
        children: [{ id: "an8", kind: "angle", props: { id: "an8", src: "asset:city" } }],
      },
      trackId: "music",
      place: { start: 1 },
    },
  },
  "multicam/addCut": { type: "multicam/addCut", params: { id: "mc1", cutId: "cu9", at: 4, angle: "an1" } },
  "multicam/moveCut": { type: "multicam/moveCut", params: { cutId: "cu2", at: 3 } },
  "multicam/removeCut": { type: "multicam/removeCut", params: { cutId: "cu2" } },
  "multicam/restoreCut": {
    type: "multicam/restoreCut",
    params: { id: "mc1", node: { id: "cu8", kind: "cut", props: { id: "cu8", at: 1, angle: "an1" } }, after: "cu2" },
  },
  "multicam/flatten": { type: "multicam/flatten", params: { id: "mc1" } },

  "layer/setTiming": { type: "layer/setTiming", params: { id: "l1", duration: 2, offset: 0.5 } },
  "layer/setProps": { type: "layer/setProps", params: { id: "l1", props: { to: 900 } } },

  "source/bake": { type: "source/bake", params: { id: "b1" } },
  "source/unroll": { type: "source/unroll", params: { id: "shot-b" } },
  "source/setProp": { type: "source/setProp", params: { id: "c2", prop: "fit", value: "none" } },
  "source/setProps": { type: "source/setProps", params: { id: "c2", props: { fit: "none", duration: 5 } } },
};

---
"@uberscene/sdk": minor
"@uberscene/player": patch
"@uberscene/render": patch
"@uberscene/kit": patch
---

`Placement` is now typed by its kind: `Parsed<K> | Unparsed` (`PlacedTitle`, `PlacedClip`, …, or a placement whose props did not parse), and `ResolvedState.items` holds it. A placement's props are no longer a loose record, so code that read `p.props.box` on a placement of any kind no longer compiles. Read props through `placed(p, "title")` or `hasProp(p, "box")`, or after checking `p.parsed` and `p.kind`; then each prop is read as its type, with no cast:

```ts
const title = placed(state.items.get(id), "title"); // PlacedTitle | undefined
title?.props.style.size; // number

if (hasProp(item, "transform")) item.props.transform?.rotation; // number | undefined
```

`typed()` is gone: a `Placement` is already the typed union. An action's `targets` check (`when`) is given the element typed by the props the action names, parsed or not. An edit is also cheaper again: trimming a clip, moving a title and setting a prop cost about what they did before typed element modules.

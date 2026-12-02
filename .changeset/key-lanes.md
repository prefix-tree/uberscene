---
"@uberscene/editor": patch
---

The shadcn editor's timeline shows the selected element's keys: a lane per keyed value, a diamond per key. Drag a key to move it, press + to add one at the playhead holding the value there, pick one to change its value and easing in the inspector, and Delete to remove it. "Key a value" starts a lane on a value with no keys yet. A value a generator moves shows as a marked lane, its params edited in the inspector. Each is one undoable edit written into the file. The editor package itself is unchanged; take the new parts with `npx shadcn add https://uberscene.prefixtree.xyz/r/editor.json`.

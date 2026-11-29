---
"@uberscene/sdk": patch
---

Edits are offered only on elements they can change. `affordances()` offered four edits on kinds that refused them
when run, and now leaves them out there:

- `effect/add` and `effect/setStack` are offered only on kinds whose schema has `effects` (not on captions).
- `clip/trimToPlayhead` is offered only on timed kinds with a length of their own (not on captions or a multicam);
  a gap and a transition keep it.
- `clip/move` is not offered on a kind that stands between two clips (a transition).
- `generator/set` is offered only on kinds with a value that takes a generator (not on audio, whose level and pan
  take keys).

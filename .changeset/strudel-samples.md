---
"@uberscene/render": minor
---

A Strudel score can play samples and the General MIDI soundfonts: `samples` names the sample maps it plays from
(`STRUDEL_SAMPLES` are the ones strudel.cc loads, for `.bank()` drum machines and the Dirt samples), and `soundfonts`
loads the `gm_*` sounds. The render's page never reaches the network: Node answers each file it asks for from a cache,
fetching it once.

Node fetches only `https:` URLs on the sample hosts (raw.githubusercontent.com, felixroos.github.io, and the hosts of
the score's own maps), so a score cannot have the render reach anything else.

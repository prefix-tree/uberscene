---
"@uberscene/render": minor
---

A Strudel score can play samples and the General MIDI soundfonts: `samples` names the sample maps it plays from
(`STRUDEL_SAMPLES` are the ones strudel.cc loads, for `.bank()` drum machines and the Dirt samples), and `soundfonts`
loads the `gm_*` sounds. The render's page never reaches the network: Node answers each file it asks for from a cache,
fetching it once.

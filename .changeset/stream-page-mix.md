---
"@uberscene/render": patch
"@uberscene/player": patch
"@uberscene/sdk": patch
---

A native-encode export (`UBERSCENE_CODECS=native-encode`, or a native mix that falls back to the page) now hands the page's mix to the native encoder about 1 MiB at a time. Before, it held the whole soundtrack as a float WAV, in several copies: about 1.4 GB for an hour, and a broken file past about 3.1 hours. The shader runner keeps the programs of its 32 most recently used sources, and deletes the others with their shaders, so typing a custom effect no longer piles up WebGL programs. An edit that adds a kit element the file does not import now adds it to the file's existing kit import, not on a second import line.

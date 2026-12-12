---
"@uberscene/render": patch
---

The native codecs (`UBERSCENE_CODECS`) are built on craft-libs from 12 December. Its VP9 decoder spends about a tenth
less CPU per frame; H.264 encoding and every format stay as they were. This needs the `uberscene-codec` built from
this version, which the first native export downloads.

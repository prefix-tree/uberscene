---
"@uberscene/render": patch
---

Native H.264 encoding (`UBERSCENE_CODECS=native-encode`) is about a fifth faster. The page converts each picture to
I420 on the GPU and sends 1.5 bytes a pixel instead of 4, and the export server streams each upload into the encoder
as it arrives instead of holding a copy, which cuts the server's own work per frame by about two thirds. This needs
the `uberscene-codec` built from this version, which reads I420 pictures (`UBI1`) as well as RGBA.

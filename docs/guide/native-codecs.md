# Native codecs (experimental)

By default Chrome decodes the footage and encodes the export. The native codecs can do either job, or both, in place
of Chrome. They run in `uberscene-codec`, a small Rust process built on FilmCraft's codecs,
[craft-video, craft-audio and craft-media](https://github.com/storytold/craft-libs). These are pure Rust and need no
FFmpeg. The player still draws every frame in the page. Only the decoding and the encoding move, the sound's included.

This page covers how pictures and sound get to the process and back, and which formats it reads and writes. To turn it on,
[Exporting](./exporting#native-codecs-experimental) has `UBERSCENE_CODECS` and the commands.

::: warning Experimental
The native codecs run only when `UBERSCENE_CODECS` asks for them, and Chrome stays the default. The first
native export downloads them, and on a CPU they are not faster than Chrome yet.
:::

## How data flows

```text
page                                  Node (the export's server)          uberscene-codec (one process per stream)
────                                  ──────────────────────────          ────────────────────────────────────────
NativeFrameSource ── /native/frames ─► reads the asset's file ──────────► decode → I420 pictures on stdout
   VideoFrame ◄────── streamed back ── pipes stdout to the page
capture → I420 ───── /native/encode ─► streams pictures in order ───────► encode (H.264, ProRes) → packets
                                      keeps the packets for the join ◄──
                                      mixPlan (with native) ◄──────────── decode-audio → float PCM
mix, interleaved ── (native-encode) ──► fed as it arrives ──────────────► encode-audio → M4A or WAV
                                      muxed with the pictures ◄─────────
```

For each stream, Node starts one `uberscene-codec`, writes to its stdin and reads its stdout. If the process exits
with an error, Node reads the error from stderr. Numbers on the wire are little-endian. `native/PROTOCOL.md` in the
repository lists every byte.

## Getting the binary

The first export with `UBERSCENE_CODECS` downloads `uberscene-codec` for your machine from this version's
[GitHub release](https://github.com/prefix-tree/uberscene/releases) into `~/.cache/uberscene/codecs/<version>/`
(`UBERSCENE_CODEC_CACHE` moves it), the way Chrome is downloaded. To download it ahead, in a Dockerfile or a CI step:

```sh
npx uberscene codecs install
```

Binaries are released for macOS (Apple silicon and Intel), Linux x64 and arm64 (glibc) and Windows x64. Each download
is checked against the SHA-256 the npm package carries, so a binary is used only if it is the one the release built.
The version is always the export's own: the two speak a protocol that changes between releases.

On another platform (Alpine, Windows on arm64), build it from the repository: `pnpm native:build` with Rust 1.95 or
later writes `native/target/release/uberscene-codec`. Name it in `UBERSCENE_CODEC_BIN`.

The export takes the first of: `UBERSCENE_CODEC_BIN`; in a checkout of the repository, the binary `pnpm
native:build` made; this version's binary in the cache, downloaded if it is not there yet.

## Decoding

1. **Probe.** `uberscene-codec probe <file>` prints one line of JSON: the display size (after rotation), duration,
   frame rate, codec, and whether the first picture actually decoded.
2. **Stream.** The page's `NativeFrameSource` asks the export server for `/native/frames/<asset>`, either a range
   (`--from`, `--to`) or a single time (`--at`). The server runs `uberscene-codec decode` on the asset's file and
   pipes its stdout straight back to the page.
3. **Wrap.** Each picture is a 32-byte header (size, colour matrix, range, time, duration) followed by 8-bit I420
   planes. The page turns each one into a `VideoFrame`, and the player draws it like a frame Chrome decoded.

When the page stops reading, the server closes the stream and the process stops. Decoding plugs into the player's
`FrameSource` seam ([How the player draws](./how-the-player-draws#decoding)), so the compositor, the effects and the
capture stay the same.

If probing says an asset can't be decoded, or the asset comes from a URL, Chrome decodes it instead, with one warning.
Images always stay in the browser; the sound is under [Sound](#sound).

## Encoding

1. **Read back.** For H.264, the page turns each captured picture into I420 on the GPU (BT.709, limited range, the
   same numbers the encoder would compute) and reads back those planes: 1.5 bytes a pixel instead of 4. ProRes, a
   size that is not a multiple of 8 wide and 4 high, and a page without WebGL2 read back RGBA (`VideoFrame.copyTo`)
   and leave the conversion to the encoder.
2. **Post.** It posts the picture to `/native/encode/<session>`, with at most two in flight.
3. **Encode.** The server streams each picture into `uberscene-codec encode` as it arrives, a 16-byte header and
   then the bytes, in order, without holding a copy. A picture cut off part way fails the piece. The process writes
   the decoder configuration first (an avcC record for H.264), then one packet per picture with its keyframe flag and
   timestamps.
4. **Join.** Node keeps the packets and writes them into the file with the other pieces. They never pass through the
   page.

The H.264 encoder writes no B-frames, and puts keyframes only at the start of each keyframe interval. Each piece is a
whole number of intervals, so the pieces join without re-encoding, the same as with Chrome
([Pieces and pages](./export-architecture#pieces-and-pages)). Every ProRes packet is a keyframe.

## One frame, end to end

With `UBERSCENE_CODECS=native-encode` and an H.264 export, each tab runs this loop for its piece. Every tab has its
own `uberscene-codec`.

```text
┌──────────── Chrome tab (one piece) ────────────┐
│ 1. draw     the <Player> at frame n: footage,  │
│             titles, effects, 3D                │
│ 2. capture  drawElementImage → canvas          │
│ 3. convert  WebGL2: RGBA → I420, readPixels    │
│             (3.1 MB a 1080p frame, not 8.3 MB) │
│ 4. send     POST /native/encode/<s>?n=…&f=i420 │
│             two frames in flight at most       │
└───────────────────────┬────────────────────────┘
                        │ HTTP on 127.0.0.1
                        ▼
┌──────────────── Node ────────────────┐
│ waits for frame n's turn, streams    │
│ the body into stdin (no copy held)   │
└───────────────────┬──────────────────┘
                    │ [UBI1 header][Y][U][V] …
                    ▼
┌───────── uberscene-codec encode ─────────┐
│ I420 → H.264, no B-frames, keyframes     │
│ only at the start of each interval       │
└───────────────────┬──────────────────────┘
                    │ [UBC1 config][UBP1 packet] …
                    ▼
┌──────────────── Node ─────────────────┐
│ keeps each piece's packets, encodes   │
│ the page's mix, joins pieces and      │
│ sound into the file, no re-encode     │
└───────────────────────────────────────┘
```

### Where the time goes

CPU per frame on 20 s of 1080p30 with four tabs, on a 4-core machine without a GPU (December 2026):

```text
Chrome drawing     ██████████████████████████████████████  78 ms
H.264 encoder      ███████████████████████████████         63 ms
I420 conversion    ████████████████                        32 ms   WebGL in software (SwiftShader)
Node, all of it    ███████████████                         30 ms   passing the pictures on is about 5
Chrome, the rest   ███████████                             22 ms
```

The tabs run at once, so the CPU is shared and the largest costs set the speed: drawing and the encoder. On a
machine with a GPU, the conversion costs almost nothing and Chrome draws faster. Chrome's own H.264 encoder takes
about 20 ms a frame, which is most of why the default export is faster on a CPU.

With more than one tab, each encoder runs on one thread. Every tab encodes its own piece, so the tabs already fill
the cores, and more threads only split the picture into slices whose edges are not smoothed. On the run above, one
thread each exported at the same speed as every core each (17.1 against 16.5 fps over three runs) and looked a little
better at the same bitrate (PSNR 37.4 against 37.1 dB at 1.5 Mbit/s). A single tab still gives its encoder every core.

Node passes the pictures on rather than the page posting them to the codec itself. A codec that listened on its own
port was tried, and exported at the same speed: the bytes cost Node about 5 ms a frame, and the encoder and the
drawing are the rest.

## Sound

With a native encoder, `uberscene-codec encode-audio` writes the soundtrack: it reads the mix as interleaved float on
stdin and writes the whole file when the input ends. Who mixes depends on who decodes:

- **`native`:** Node runs `mixPlan`, the page's own mixer, so volume, fades, ducking, pan and speed sound the same. Its
  sound comes from `uberscene-codec decode-audio`: each range planar float at the file's own rate, silence where the
  file has none. Decoding starts 120 ms before the range and drops the warm-up, so a decoder started mid-stream gives
  what a decode from the start gives. The page plays no part in the sound.
- **`native-encode`:** the page mixes as with Chrome and streams the mix to Node a stretch at a time, as interleaved
  32-bit float stereo, which Node feeds to the encoder as it arrives.

An asset whose sound the native decoder cannot read (FLAC, Vorbis, or one served from a URL) sends the whole mix back
to the page, with one warning. An MP3 export keeps the page's encoder (Mediabunny's WebAssembly MP3), since the
native MP3 has no gapless header yet.

## Formats

| Decodes | Containers |
|---|---|
| H.264, HEVC (8 and 10 bit) | MP4/MOV, Matroska/WebM |
| VP8, VP9, AV1 | MP4/MOV, Matroska/WebM |
| ProRes, DNxHD/DNxHR | MP4/MOV, Matroska/WebM |

| Encodes | Into |
|---|---|
| H.264, High profile, BT.709 limited range | MP4 |
| ProRes: Proxy, LT, 422, 422 HQ, 4444 | MOV (`--codec prores`; `--quality` picks the profile) |

| Sound decodes | Containers |
|---|---|
| AAC, Opus, MP3, AC-3/E-AC-3, ALAC, PCM | MP4/MOV, Matroska/WebM, Ogg, WAV, AIFF, raw ADTS and MP3 |

| Sound encodes | For |
|---|---|
| AAC-LC in an M4A, its edit list trimming the encoder's priming | MP4 |
| 24-bit PCM | MOV |
| 16-bit PCM | WAV |

Pictures reach the page as 8-bit 4:2:0. Higher bit depths and 4:2:2/4:4:4 are converted, alpha is dropped, and a
rotated file is turned upright. What the native codecs leave to Chrome is listed under
[Exporting](./exporting#native-codecs-experimental).

## Next

- [Exporting](./exporting#native-codecs-experimental): `UBERSCENE_CODECS`, ProRes and the export options.
- [How the export works](./export-architecture): the page, the pieces and the sound.
- [How the player draws](./how-the-player-draws): the frame-source seam the decoder plugs into.

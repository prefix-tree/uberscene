// Where a file's sound really starts, which the times on its decoded blocks do not always say:
//
// - An MP3 begins with its encoder's delay, about 25 ms of silence that the file's LAME header gives the length of. A
//   player that skips it (ffmpeg, a browser's own `<audio>`) hears the sound where it was recorded.
// - An Opus or Vorbis decoder drops sound whenever it starts (Opus's pre-skip, Vorbis's first packet), and the blocks
//   after it are timed as if nothing was dropped, so they are early by that much. The start of a file is timed for it,
//   but for Opus in an MP4; a WebM's Opus is timed for it everywhere.
//
// The preview's audio source and the export's PCM both read a range through this, as `uberscene-codec` does by itself.
import {
  type EncodedPacket,
  EncodedPacketSink,
  type Input,
  type InputAudioTrack,
  MP3,
  MP4,
  OGG,
  QTFF,
} from "mediabunny";

import type { MediaHandle } from "../types";
import { AUDIO_PREROLL_SECONDS } from "./block-grid";

/** What to decode for a range of the sound, and how to place it. */
export interface DecodeWindow {
  /** Seconds, on the clock of the file's blocks. */
  readonly from: number;
  readonly to: number;
  /** Seconds to add to each block's time before it goes on the grid. */
  readonly late: number;
  /** Samples of the file before its sound: taken off a block's place. */
  readonly delay: number;
}

export class AudioTiming {
  private constructor(
    private readonly sampleRate: number,
    private readonly delay: number,
    private readonly dropped: Dropped | null,
  ) {}

  static async of(input: Input, track: InputAudioTrack, handle: MediaHandle): Promise<AudioTiming> {
    const [format, sampleRate] = await Promise.all([input.getFormat(), track.getSampleRate()]);
    if (format === MP3) return new AudioTiming(sampleRate, await mp3DelayOf(handle), null);
    const codec = await track.getCodec();
    if (codec === "vorbis") return new AudioTiming(sampleRate, 0, await droppedByVorbis(track));
    if (codec !== "opus") return new AudioTiming(sampleRate, 0, null);
    const preSkip = opusPreSkip((await track.getDecoderConfig())?.description) / 48_000;
    if (format === MP4 || format === QTFF) return new AudioTiming(sampleRate, 0, () => Promise.resolve(preSkip));
    if (format !== OGG) return new AudioTiming(sampleRate, 0, null);
    return new AudioTiming(sampleRate, 0, await afterTheFirst(track, () => preSkip));
  }

  /** The window that gives seconds [from, to) of the sound, begun a little early for the decoder to settle. */
  async window(from: number, to: number): Promise<DecodeWindow> {
    const lead = this.delay / this.sampleRate;
    const start = Math.max(0, from + lead - AUDIO_PREROLL_SECONDS);
    return { from: start, to: to + lead, late: (await this.dropped?.(start)) ?? 0, delay: this.delay };
  }
}

type Dropped = (from: number) => Promise<number>;

/** A Vorbis decoder's first packet only primes it, so it drops that packet's length. */
const droppedByVorbis = (track: InputAudioTrack): Promise<Dropped> => afterTheFirst(track, (packet) => packet.duration);

/** The seconds a decoder drops when it starts at a time: none at the file's first packet, `drop` at any other. */
async function afterTheFirst(track: InputAudioTrack, drop: (packet: EncodedPacket) => number): Promise<Dropped> {
  const packets = new EncodedPacketSink(track);
  const first = await packets.getFirstPacket({ metadataOnly: true });
  return async (from) => {
    const packet = await packets.getKeyPacket(from, { metadataOnly: true });
    return !first || !packet || packet.timestamp <= first.timestamp ? 0 : drop(packet);
  };
}

/** `OpusHead`'s pre-skip, in samples at 48 kHz. */
function opusPreSkip(head: AllowSharedBufferSource | undefined): number {
  if (!head) return 0;
  const view = ArrayBuffer.isView(head)
    ? new DataView(head.buffer, head.byteOffset, head.byteLength)
    : new DataView(head);
  return view.byteLength >= 12 ? view.getUint16(10, true) : 0;
}

/** Bytes that hold an MP3's first frame, and with it its LAME header. */
const HEAD_BYTES = 4096;
/** Samples every MP3 decoder is late by, beside the encoder's own delay. */
const DECODER_DELAY = 529;

async function mp3DelayOf(handle: MediaHandle): Promise<number> {
  const head = await bytesOf(handle, 0, HEAD_BYTES);
  const tag = id3Length(head);
  return mp3Delay(tag === 0 ? head : await bytesOf(handle, tag, HEAD_BYTES));
}

/** The length of the ID3v2 tag a file starts with (a title, a cover), or 0. */
export function id3Length(head: Uint8Array): number {
  if (head.length < 10 || String.fromCharCode(...head.subarray(0, 3)) !== "ID3") return 0;
  const [a = 0, b = 0, c = 0, d = 0] = head.subarray(6, 10);
  const footer = ((head[5] as number) & 0x10) !== 0 ? 10 : 0;
  return 10 + footer + ((a & 0x7f) << 21) + ((b & 0x7f) << 14) + ((c & 0x7f) << 7) + (d & 0x7f);
}

/** The samples before the sound of an MP3 whose frames start at `bytes`; 0 when no header says, as nothing can. */
export function mp3Delay(bytes: Uint8Array): number {
  const at = bytes.findIndex((b, i) => b === 0xff && ((bytes[i + 1] ?? 0) & 0xe0) === 0xe0);
  if (at < 0) return 0;
  const version = ((bytes[at + 1] as number) >> 3) & 3;
  const mono = (bytes[at + 3] ?? 0) >> 6 === 3;
  // The header's place depends on the size of the frame's side information.
  const xing = at + 4 + (version === 3 ? (mono ? 17 : 32) : mono ? 9 : 17);
  const word = String.fromCharCode(...bytes.subarray(xing, xing + 4));
  if ((word !== "Xing" && word !== "Info") || bytes.length < xing + 8) return 0;
  const flags = bytes[xing + 7] as number;
  const lame = xing + 8 + (flags & 1 ? 4 : 0) + (flags & 2 ? 4 : 0) + (flags & 4 ? 100 : 0) + (flags & 8 ? 4 : 0);
  const [high, low] = [bytes[lame + 21], bytes[lame + 22]];
  // Written by LAME and by what encodes with it: the encoder's name, then its delay in 12 bits.
  if (high === undefined || low === undefined || !/^(LAME|Lav[cf]|L3\.9)/.test(ascii(bytes, lame))) return 0;
  return (high << 4) + (low >> 4) + DECODER_DELAY;
}

const ascii = (bytes: Uint8Array, at: number): string => String.fromCharCode(...bytes.subarray(at, at + 4));

async function bytesOf(handle: MediaHandle, from: number, length: number): Promise<Uint8Array> {
  if (handle.kind === "blob") return new Uint8Array(await handle.blob.slice(from, from + length).arrayBuffer());
  if (handle.kind !== "url") return new Uint8Array(0);
  const response = await fetch(handle.url, { headers: { range: `bytes=${from}-${from + length - 1}` } });
  if (!response.ok || !response.body) return new Uint8Array(0);
  // A server that ignores the range sends the file from its start: read as far as needed, then let it go.
  const skip = response.status === 206 ? 0 : from;
  const out = new Uint8Array(length);
  const reader = response.body.getReader();
  let at = -skip;
  while (at < length) {
    const { done, value } = await reader.read();
    if (done) break;
    const part = value.subarray(Math.max(0, -at), Math.max(0, length - at));
    out.set(part, Math.max(0, at));
    at += value.length;
  }
  await reader.cancel().catch(() => undefined);
  return out.subarray(0, Math.max(0, Math.min(at, length)));
}

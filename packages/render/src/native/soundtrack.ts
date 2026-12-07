// The soundtrack of an export whose encoder is native: mixed here, from sound the native decoder reads, when decoding
// is native too; mixed in the page otherwise. Either way `uberscene-codec encode-audio` writes the file the export
// muxes: AAC in an M4A for an MP4, 24-bit PCM for a MOV, 16-bit PCM for a WAV, MP3 for an MP3.
import { type ChildProcess, spawn } from "node:child_process";

import type { MediaResolver } from "@uberscene/player/engine";
import type { ResolvedState } from "@uberscene/sdk";

import { exportMix, interleaved, soundtrackPlan, soundtrackRate } from "../export-mix";
import type { PcmBuffer, PcmProvider } from "../mixer";

/** The file a soundtrack goes in: the export's own container, or the video's for a video. */
export type SoundContainer = "mp4" | "mov" | "wav" | "mp3";

export interface NativeSoundtrack {
  /** The encoded file, or null when the range has no sound. */
  readonly bytes: Uint8Array | null;
  readonly warnings: readonly string[];
}

/** What `encode-audio` writes for each container. */
const ENCODE: Readonly<Record<SoundContainer, readonly string[]>> = {
  mp4: ["--format", "aac"],
  mov: ["--format", "wav", "--bits", "24"],
  wav: ["--format", "wav", "--bits", "16"],
  mp3: ["--format", "mp3"],
};

/** The sound of an asset the native decoder cannot read: the export mixes in the page instead. */
export class NativeSoundUnavailable extends Error {}

/** Decodes audio ranges with `uberscene-codec decode-audio`: planar float PCM at each file's own rate. */
export class NativePcm implements PcmProvider {
  /** Decoders still running: the mix loads the next chunks ahead, and stops them all when it ends or fails. */
  private readonly running = new Set<ChildProcess>();

  constructor(
    private readonly binary: string,
    private readonly media: MediaResolver,
  ) {}

  async range(asset: string, from: number, to: number): Promise<PcmBuffer> {
    // An asset that cannot be found goes back to the page's mix, which fails it or makes it silent as the export asks.
    const handle = await this.media.resolve(asset).catch((error: unknown) => {
      throw new NativeSoundUnavailable(`${asset} cannot be opened: ${message(error)}`);
    });
    if (handle.kind !== "path")
      throw new NativeSoundUnavailable(`${asset} is served from a URL, and the native decoder reads files`);
    let bytes: Buffer;
    try {
      bytes = await run(
        this.binary,
        ["decode-audio", handle.path, "--from", String(from), "--to", String(to)],
        this.running,
      );
    } catch (error) {
      throw new NativeSoundUnavailable(`the native decoder cannot read the sound of ${asset}: ${message(error)}`);
    }
    return parseStretch(bytes, to - from);
  }

  /** Stops the decoders still running, as when one asset cannot be read and the page mixes instead. */
  dispose(): void {
    for (const child of this.running) child.kill();
    this.running.clear();
  }
}

/** The header before decoded sound: `UBA1`, sample rate, channels, frames (u32 each), then each channel in turn. */
const AUDIO_HEADER = 16;

export function parseStretch(bytes: Uint8Array, seconds: number): PcmBuffer {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < AUDIO_HEADER || String.fromCharCode(...bytes.subarray(0, 4)) !== "UBA1")
    throw new Error("the native decoder wrote no sound header");
  const sampleRate = view.getUint32(4, true);
  const count = view.getUint32(8, true);
  const frames = view.getUint32(12, true);
  // A file with no audio track is silence, as the browser's decoder makes it.
  if (count === 0) return { sampleRate: 48000, channels: [new Float32Array(Math.max(1, Math.ceil(seconds * 48000)))] };
  if (bytes.length !== AUDIO_HEADER + count * frames * 4)
    throw new Error(`the native decoder's sound is ${bytes.length} bytes, not ${count} channels of ${frames} frames`);
  // Copied out, so each channel is aligned whatever the buffer's offset (a Node Buffer's `slice` would be a view).
  const channels = Array.from({ length: count }, (_, ch) => {
    const plane = new Float32Array(frames);
    const at = AUDIO_HEADER + ch * frames * 4;
    new Uint8Array(plane.buffer).set(bytes.subarray(at, at + frames * 4));
    return plane;
  });
  return { sampleRate, channels };
}

/**
 * The composition's sound over [from, to), mixed here with the native decoder's PCM and encoded natively. Throws
 * `NativeSoundUnavailable` when an asset's sound is one the native decoder cannot read.
 */
export async function mixNatively(options: {
  readonly binary: string;
  readonly state: ResolvedState;
  readonly media: MediaResolver;
  readonly from: number;
  readonly to: number;
  readonly container: SoundContainer;
  readonly bitrate: number;
}): Promise<NativeSoundtrack> {
  const { state, from, to } = options;
  const plan = soundtrackPlan(state, from, to);
  if (plan.length === 0) return { bytes: null, warnings: [] };
  const sampleRate = soundtrackRate(state);
  const pcm = new NativePcm(options.binary, options.media);
  const mix = exportMix(plan, pcm, { sampleRate, from, to });
  let bytes: Uint8Array;
  try {
    ({ bytes } = await encodeSound({
      ...options,
      sampleRate,
      feed: async (write) => {
        for await (const block of mix.blocks) await write(new Uint8Array(interleaved(block).buffer));
      },
    }));
  } finally {
    pcm.dispose();
  }
  const clips = mix.clipping();
  return { bytes, warnings: clips ? [clips] : [] };
}

/**
 * Sound encoded natively as `feed` writes it: interleaved float stereo at `sampleRate`, clamped, in stretches of any
 * length. Resolves with the file and what `feed` returned.
 */
export async function encodeSound<T>(options: {
  readonly binary: string;
  readonly container: SoundContainer;
  readonly sampleRate: number;
  readonly bitrate: number;
  readonly feed: (write: (pcm: Uint8Array) => Promise<void>) => Promise<T>;
}): Promise<{ readonly bytes: Uint8Array; readonly fed: T }> {
  const encoder = startEncoder(options.binary, options.container, options.sampleRate, options.bitrate);
  let fed: T;
  try {
    fed = await options.feed(encoder.write);
  } catch (error) {
    encoder.kill();
    throw error;
  }
  return { bytes: await encoder.end(), fed };
}

interface Encoder {
  /** Writes interleaved f32 bytes, resolving once the process has taken them. */
  write(bytes: Uint8Array): Promise<void>;
  /** Ends the input and resolves with the whole file. */
  end(): Promise<Uint8Array>;
  kill(): void;
}

function startEncoder(binary: string, container: SoundContainer, sampleRate: number, bitrate: number): Encoder {
  const args = [
    "encode-audio",
    ...ENCODE[container],
    "--rate",
    String(sampleRate),
    "--channels",
    "2",
    "--kbps",
    String(Math.max(1, Math.round(bitrate / 1000))),
  ];
  const child = spawn(binary, args, { stdio: ["pipe", "pipe", "pipe"] });
  const out: Buffer[] = [];
  const err: Buffer[] = [];
  child.stdout.on("data", (b: Buffer) => out.push(b));
  child.stderr.on("data", (b: Buffer) => err.push(b));
  child.stdin.on("error", () => undefined);
  const closed = new Promise<number | null>((ok, fail) => {
    child.on("error", fail);
    child.on("close", ok);
  });
  // Read when the encoder is finished; a start that fails before then is reported by the write it breaks, so the
  // rejection must not go unhandled in the meantime.
  closed.catch(() => undefined);
  const failure = (code: number | null): Error =>
    new Error(`the native audio encoder failed: ${Buffer.concat(err).toString().trim() || `exit ${code}`}`);
  return {
    write: (bytes) =>
      new Promise<void>((ok, fail) => {
        if (child.exitCode !== null) {
          fail(failure(child.exitCode));
          return;
        }
        child.stdin.write(bytes, (error) => (error ? fail(error) : ok()));
      }),
    async end() {
      child.stdin.end();
      const code = await closed;
      if (code !== 0) throw failure(code);
      return new Uint8Array(Buffer.concat(out));
    },
    kill: () => child.kill(),
  };
}

function run(binary: string, args: readonly string[], running: Set<ChildProcess>): Promise<Buffer> {
  return new Promise((ok, fail) => {
    const child = spawn(binary, args, { stdio: ["ignore", "pipe", "pipe"] });
    running.add(child);
    child.on("close", () => running.delete(child));
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (b: Buffer) => out.push(b));
    child.stderr.on("data", (b: Buffer) => err.push(b));
    child.on("error", fail);
    child.on("close", (code) =>
      code === 0
        ? ok(Buffer.concat(out))
        : fail(new Error(Buffer.concat(err).toString().trim() || `uberscene-codec exited with ${code}`)),
    );
  });
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

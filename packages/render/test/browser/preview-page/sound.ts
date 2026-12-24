// Sound, faster than it plays. `preview`: the player's engine, its decoder and its Web Audio output over an offline
// context, so a test reads what a person would hear from `from` on. `decoded`: a file as the preview and the export
// each read it. See `helpers/sound-page.ts`.

import { type AssetManifest, collectModule, loadModule, resolve } from "@uberscene/sdk";

import { AudioEngine, WebAudioOutput } from "../../../../player/src/audio";
import { ManualClock, Transport } from "../../../../player/src/clock";
import { MediabunnyInputs, mediabunnyAudioSourceFactory } from "../../../../player/src/media";
import { MediabunnyPcm } from "../../../src/pcm";

const RATE = 48000;

interface SoundApi {
  /** The left channel, as base64 of float samples at 48 kHz. */
  preview(args: { source: string; manifest: AssetManifest; from: number; seconds: number }): Promise<string>;
  /** Seconds [from, to) of a file's first channel as the preview and the export decode it, each as base64. */
  decoded(file: string, from: number, to: number): Promise<readonly [string, string]>;
}

declare global {
  interface Window {
    __sound: SoundApi;
  }
}

const blobOf = async (id: string): Promise<Blob> => (await fetch(`/${id}`)).blob();

function base64(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

const decoded: SoundApi["decoded"] = async (file, from, to) => {
  const media = { kind: "blob" as const, blob: await blobOf(file) };
  const context = new OfflineAudioContext(2, RATE, RATE);
  const source = mediabunnyAudioSourceFactory(new MediabunnyInputs())(file, media, context as never);
  await source.open();
  const pcm = new MediabunnyPcm({ resolve: () => Promise.resolve(media) });
  const exported = (await pcm.range(file, from, to)).channels[0] as Float32Array;
  return [base64((await source.range(from, to)).getChannelData(0)), base64(exported)];
};

const preview: SoundApi["preview"] = async ({ source, manifest, from, seconds }) => {
  const state = resolve(collectModule(loadModule(source) as never), manifest);
  const context = new OfflineAudioContext(2, Math.round(seconds * RATE), RATE);
  const inputs = new MediabunnyInputs();
  const make = mediabunnyAudioSourceFactory(inputs);
  // The clock stands still at 0, where the context starts: the engine's times are the context's.
  const transport = new Transport(new ManualClock(), state.composition.duration);
  transport.seek(from);
  transport.play();
  const errors: string[] = [];
  const pending: Promise<unknown>[] = [];
  const track = <T>(p: Promise<T>): Promise<T> => {
    pending.push(p.catch(() => undefined));
    return p;
  };
  const opened = new Map<string, Promise<ReturnType<typeof make>>>();
  const engine = new AudioEngine({
    output: new WebAudioOutput(context as unknown as AudioContext),
    transport,
    toContextTime: (t) => t,
    state: () => state,
    audioSource: (id) => {
      const open =
        opened.get(id) ??
        (async () => {
          const s = make(id, { kind: "blob", blob: await blobOf(id) }, context as never);
          await s.open();
          return s;
        })();
      opened.set(id, open);
      return open.then((s) => ({
        open: () => s.open(),
        close: () => s.close(),
        range: (a, b) => track(s.range(a, b)),
      }));
    },
    setInterval: () => null,
    clearInterval: () => undefined,
    onError: (e) => errors.push(`${e.id}: ${e.error.message}`),
  });
  engine.start();
  // The timer's ticks, until every sound of the stretch has been planned, decoded and scheduled.
  for (let i = 0; i < seconds * 10; i++) engine.tick();
  await Promise.all(opened.values());
  for (let seen = -1; seen !== pending.length; ) {
    seen = pending.length;
    await Promise.all(pending);
    await new Promise((r) => setTimeout(r, 50));
  }
  if (errors.length > 0) throw new Error(errors.join("; "));
  return base64((await context.startRendering()).getChannelData(0));
};

window.__sound = { preview, decoded };

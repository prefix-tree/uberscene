// An <Audio> that names something with nothing to hear says so, in the file and when an action would add one.
import { describe, expect, it } from "vitest";

import { buildSourceIndex, collectModule, Executor, foldToSource, loadModule, resolve } from "@uberscene/sdk";

const file = (audio: string) => `import { Audio, Composition, Track } from "@uberscene/kit";

export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="sound" layout="free">
        ${audio}
      </Track>
    </Composition>
  );
}
`;
const sound = { sampleRate: 48000, channels: 2, streams: 1 };
const video = { kind: "video" as const, duration: 10, fps: 30, width: 640, height: 360 };
const manifest = {
  assets: {
    talk: { id: "talk", ...video, audio: sound },
    silent: { id: "silent", ...video },
    picture: { id: "picture", kind: "image" as const, duration: 0, width: 10, height: 10 },
    song: { id: "song", kind: "audio" as const, duration: 20, audio: sound },
    // Measured by nothing: an audio asset is taken to sound.
    bare: { id: "bare", kind: "audio" as const, duration: 20 },
  },
} as never;
const tree = (text: string) => collectModule(loadModule(text) as never, {}, { index: buildSourceIndex(text) } as never);
const errorsOf = (src: string) =>
  resolve(tree(file(`<Audio id="a" src="asset:${src}" start={1} duration={2} />`)), manifest).errors;

describe("the source of an <Audio>", () => {
  it.each(["talk", "song", "bare"])("takes %s", (src) => {
    expect(errorsOf(src)).toEqual([]);
  });

  it.each([
    ["silent", "a video with no sound"],
    ["picture", "an image"],
  ])("refuses %s, which has nothing to hear", (src, is) => {
    expect(errorsOf(src)).toEqual([
      { code: "NO_SOUND", id: "a", prop: "src", message: expect.stringContaining(`asset:${src} is ${is}`) },
    ]);
  });

  it("refuses to add one", () => {
    const exec = new Executor({ tree: tree(file("")), manifest, now: () => 0 });
    const add = (src: string) =>
      exec.execute({
        type: "audio/add",
        params: { id: src, trackId: "sound", src: `asset:${src}`, place: { start: 0 } },
      });
    const refused = add("silent");
    expect(refused.ok).toBe(false);
    expect(refused).toMatchObject({ errors: [{ message: expect.stringContaining("NO_SOUND") }] });
    expect(add("song").ok).toBe(true);
  });
});

describe("audio/setMuted", () => {
  it("writes `muted` beside the volume and fades it keeps", () => {
    const text = file('<Audio id="a" src="asset:song" start={1} in={2} out={6} volume={0.5} fade={{ in: 1 }} />');
    const exec = new Executor({ tree: tree(text), manifest, now: () => 0 });
    expect(exec.execute({ type: "audio/setMuted", params: { id: "a", value: true } }).ok).toBe(true);
    const written = foldToSource(text, exec.log(), exec.state()).text;
    expect(written).toContain("volume={0.5} fade={{ in: 1 }} muted");
    expect(resolve(tree(written), manifest).items.get("a")?.props).toMatchObject({ muted: true, volume: 0.5 });
  });
});

import { Audio, Clip, Composition, Track } from "@uberscene/kit";
import type { AssetManifest } from "@uberscene/sdk";

/** The test media: bars burns each frame's number into its top rows in binary; tone is a steady 660 Hz. */
export const manifest: AssetManifest = {
  assets: {
    bars: {
      id: "bars",
      kind: "video",
      duration: 10,
      fps: 30,
      width: 640,
      height: 360,
      audio: { sampleRate: 48000, channels: 1, streams: 1 },
    },
    tone: { id: "tone", kind: "audio", duration: 20, audio: { sampleRate: 48000, channels: 1, streams: 1 } },
  },
};

/** Footage and a sound, so the timeline's bars show a filmstrip and a waveform. */
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="picture" name="Picture" layout="free">
        <Clip id="bars" src="asset:bars" start={0} in={2} out={8} />
      </Track>
      <Track id="sound" name="Sound" layout="free">
        <Audio id="tone" src="asset:tone" start={0} duration={6} volume={0.2} />
      </Track>
    </Composition>
  );
}

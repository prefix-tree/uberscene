import { Camera, Composition, Title, Track } from "@uberscene/kit";
import type { AssetManifest } from "@uberscene/sdk";

export const manifest: AssetManifest = { assets: {} };

/**
 * A camera that has moved and closed in, over two tracks: one a focal length behind it, which takes half of the
 * move, and one at its own depth. A drag on the picture has to undo each track's own view.
 */
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360} background={{ type: "color", color: "#101418" }}>
      <Camera id="cam" x={80} y={-20} zoom={1.5}>
        <Track id="far" name="Far" layout="free" depth={1}>
          <Title id="deep" start={0} duration={4} style={{ size: 40 }}>
            Deep
          </Title>
        </Track>
        <Track id="focal" name="Focal" layout="free">
          <Title id="flat" start={0} duration={4} box={{ x: 60, y: 80 }} style={{ size: 40 }}>
            Flat
          </Title>
        </Track>
      </Camera>
    </Composition>
  );
}

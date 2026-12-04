// A clip that plays the lit sphere scene from its first frame: the browser test's edit for keyed lights.
import { Clip, Composition, Track } from "@uberscene/kit";

import * as lit from "./lit.scene.js";

export const manifest = { assets: {} };

export default function Lit() {
  return (
    <Composition id="lit" width={1920} height={1080} fps={30}>
      <Track id="shots" layout="free">
        <Clip id="lit-shot" src={lit} start={0} />
      </Track>
    </Composition>
  );
}

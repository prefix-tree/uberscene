// Every action's handler, in one table keyed by action type. Each file that defines handlers exports one object of
// them (`<area>Handlers`), spread here; the type asks for a handler for every action in `ActionMap`, so one missing
// fails the build at this file. The handlers import the registry, which reads this table inside its functions only:
// enter the handlers through the registry (or the package entry), never through one handler file first.
import { audioHandlers } from "../../elements/audio/actions";
import { cameraHandlers } from "../../elements/camera/actions";
import { captionsHandlers } from "../../elements/captions/actions";
import { clipHandlers } from "../../elements/clip/actions";
import { layerHandlers } from "../../elements/layer/actions";
import { markerHandlers } from "../../elements/marker/actions";
import { multicamHandlers } from "../../elements/multicam/actions";
import { nestedHandlers } from "../../elements/nested/actions";
import { slideHandlers } from "../../elements/slide/actions";
import { titleHandlers } from "../../elements/title/actions";
import { trackHandlers } from "../../elements/track/actions";
import { transitionHandlers } from "../../elements/transition/actions";
import type { HandlerTable } from "../registry";
import { clipPropsHandlers } from "./clip-props";
import { clipStructureHandlers } from "./clip-structure";
import { clipTimingHandlers } from "./clip-timing";
import { compositionHandlers } from "./composition";
import { effectHandlers } from "./effect";
import { maskHandlers } from "./mask";
import { overlayHandlers } from "./overlay";

export const HANDLERS = {
  ...compositionHandlers,
  ...clipStructureHandlers,
  ...clipTimingHandlers,
  ...clipPropsHandlers,
  ...effectHandlers,
  ...overlayHandlers,
  ...maskHandlers,
  // A kind with a folder of its own keeps its own actions there.
  ...audioHandlers,
  ...cameraHandlers,
  ...captionsHandlers,
  ...clipHandlers,
  ...layerHandlers,
  ...markerHandlers,
  ...multicamHandlers,
  ...nestedHandlers,
  ...slideHandlers,
  ...titleHandlers,
  ...trackHandlers,
  ...transitionHandlers,
} satisfies HandlerTable;

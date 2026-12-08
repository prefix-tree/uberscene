// The player's part of a `<Slides>`: nothing of its own. It is not drawn; the tracks of its slides are.
import type { PlayerElement } from "../element";

export const slides: PlayerElement<"slides"> = { kind: "slides" };

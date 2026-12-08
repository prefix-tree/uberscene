// The player's part of a `<Slide>`: nothing of its own. It is not drawn; the tracks of its slides are.
import type { PlayerElement } from "../element";

export const slide: PlayerElement<"slide"> = { kind: "slide" };

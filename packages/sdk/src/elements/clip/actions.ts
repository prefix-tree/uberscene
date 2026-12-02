// The action that adds a clip to a track.
import { mediaHandler } from "../../actions/handlers/clip-structure";
import type { Handlers } from "../../actions/registry";

export const clipHandlers = { "clip/add": mediaHandler("clip/add", "clip") } satisfies Handlers;

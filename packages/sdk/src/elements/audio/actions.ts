// The action that adds a sound to a track.
import { mediaHandler } from "../../actions/handlers/clip-structure";
import type { Handlers } from "../../actions/registry";

export const audioHandlers = { "audio/add": mediaHandler("audio/add", "audio") } satisfies Handlers;

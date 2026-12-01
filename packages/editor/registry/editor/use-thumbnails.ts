import { useEffect, useState } from "react";

import { createThumbnailer, type Thumbnailer, usePlayer } from "@uberscene/player";

/**
 * A thumbnailer over the player's media: the pictures and sound levels the timeline's bars draw, decoded in the
 * background and kept while the editor is open. Null for the first render.
 */
export function useThumbnailer(): Thumbnailer | null {
  const core = usePlayer();
  const [thumbnailer, setThumbnailer] = useState<Thumbnailer | null>(null);
  useEffect(() => {
    const t = createThumbnailer({ resolve: (id) => core.resolveMedia(id) });
    setThumbnailer(t);
    return () => t.dispose();
  }, [core]);
  return thumbnailer;
}

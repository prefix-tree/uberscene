import { useEffect, useState } from "react";

import { holdLayerFrame } from "./engines";

/** Reads an `asset:` reference (or a bare asset id) as a URL free code can load; null when it has no file. */
export type AssetResolver = (ref: string) => Promise<string | null>;

/**
 * The installed resolver lives on `globalThis`, for the same reason as the layer clock: a file loaded by a tool may
 * carry its own copy of the kit, and its `useAssetUrl()` must still find the player's media.
 */
const slot = ((globalThis as Record<symbol, { impl: (() => AssetResolver) | null }>)[
  Symbol.for("@uberscene/kit/asset-resolver")
] ??= { impl: null });

/**
 * A function that turns an `asset:` reference into a URL, for code inside a `<Layer>` that loads media itself (a
 * three.js loader, an `Image`). The URL lasts as long as the component that asked for the resolver.
 */
export function useAssetResolver(): AssetResolver {
  const impl = slot.impl;
  if (!impl) {
    throw new Error(
      "useAssetResolver() needs a Player. The kit does not render; install one with installAssetResolver().",
    );
  }
  return impl();
}

/**
 * The URL of an asset of the manifest, for an `<img>` or a CSS background inside a `<Layer>`: null until it is
 * read. An export waits for it, so the first frame captured has the URL.
 */
export function useAssetUrl(ref: string): string | null {
  const resolve = useAssetResolver();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const release = holdLayerFrame();
    resolve(ref)
      .then((found) => {
        if (live) setUrl(found);
      })
      .catch(() => {
        if (live) setUrl(null);
      })
      .finally(release);
    return () => {
      live = false;
      release();
    };
  }, [resolve, ref]);
  return url;
}

export function installAssetResolver(fn: (() => AssetResolver) | null): void {
  slot.impl = fn;
}

import { useContext, useSyncExternalStore } from "react";

import type { LayerClock } from "@uberscene/kit";
import { installAssetResolver, installLayerClock } from "@uberscene/kit/schema";

import type { PlayerCore } from "../player";
import { LayerContext, PlayerContext } from "./context";
import { useAssetUrls } from "./media";

export function usePlayer(): PlayerCore {
  const core = useContext(PlayerContext);
  if (!core) throw new Error("usePlayer() must be used inside <Player>");
  return core;
}

export function useCompositionTime(): number {
  const core = usePlayer();
  return useSyncExternalStore(
    (fn) => core.subscribeTime(fn),
    () => core.getTime().time,
    () => core.getTime().time,
  );
}

/**
 * The time the overlays are drawn at: the composition time, except while the paused preview captures the moments of
 * a blurred frame, when it is each moment in turn and the play head stays put.
 */
export function useDrawnTime(): number {
  const core = usePlayer();
  return useSyncExternalStore(
    (fn) => core.subscribeDrawn(fn),
    () => core.getDrawnTime(),
    () => core.getDrawnTime(),
  );
}

export function useCompositionFrame(): number {
  const core = usePlayer();
  return useSyncExternalStore(
    (fn) => core.subscribeTime(fn),
    () => core.getTime().frame,
    () => core.getTime().frame,
  );
}

/** What the kit's `useLayer()` and `useT()` delegate to while a Player is mounted. */
export function useLayerClock(): LayerClock {
  const clock = useContext(LayerContext);
  if (!clock) throw new Error("useLayer() and useT() are only valid inside a <Layer>");
  return clock;
}

/** 0..1 progress through the enclosing Layer. */
export function useLayerT(): number {
  return useLayerClock().t;
}

let mounted = 0;

/** Installs the kit's layer hooks for the first mounted Player and removes them after the last unmounts. */
export function retainUseT(): () => void {
  if (mounted++ === 0) {
    installLayerClock(useLayerClock);
    installAssetResolver(useAssetUrls);
  }
  return () => {
    if (--mounted === 0) {
      installLayerClock(null);
      installAssetResolver(null);
    }
  };
}

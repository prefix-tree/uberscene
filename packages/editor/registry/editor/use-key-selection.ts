import { useSyncExternalStore } from "react";

import type { KeyPick } from "./keys";

// The key picked on the timeline, shared by the timeline, the inspector and the editor's Delete key. It is kept here,
// beside the parts that read it, so the editor package's own selection stays one element id.
let picked: KeyPick | null = null;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Picks a key or a lane's generator, or (`null`) nothing. */
export function pickKey(next: KeyPick | null): void {
  if (next === picked) return;
  picked = next;
  for (const listener of listeners) listener();
}

/** The key picked on the timeline, and a function to pick another. */
export function useKeySelection(): readonly [KeyPick | null, (next: KeyPick | null) => void] {
  return [useSyncExternalStore(subscribe, () => picked), pickKey] as const;
}

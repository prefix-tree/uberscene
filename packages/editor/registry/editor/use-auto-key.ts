import { useSyncExternalStore } from "react";

// Whether a drag on the picture writes keys at the playhead, shared by the handles, their toggle and the editor's K key.
// It is kept here, beside the parts that read it, as the key picked on the timeline is (use-key-selection.ts).
let on = false;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Turns auto-key on or off. */
export function setAutoKey(next: boolean): void {
  if (next === on) return;
  on = next;
  for (const listener of listeners) listener();
}

/** Whether auto-key is on, and a function to turn it on or off. */
export function useAutoKey(): readonly [boolean, (next: boolean) => void] {
  return [useSyncExternalStore(subscribe, () => on), setAutoKey] as const;
}

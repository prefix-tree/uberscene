import { Plus, Waves } from "lucide-react";
import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";

import { useEdit, useEditor } from "@uberscene/editor";
import { useCompositionTime, usePlayer } from "@uberscene/player";
import type { ActionInput } from "@uberscene/sdk";

import {
  keyedChildrenOf,
  keyTime,
  type Lane,
  type LaneKey,
  lanesOf,
  newLanes,
  picks,
  timelineLanesOf,
  valueAt,
} from "./keys";
import { useKeySelection } from "./use-key-selection";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** The pixels a pointer must travel before a press on a key becomes a drag rather than a click. */
const SLOP = 3;

interface Drag {
  readonly element: string;
  readonly path: string;
  readonly at: number;
  /** Seconds the pointer has travelled, on whole frames. */
  readonly delta: number;
}

/**
 * The keys of one element, a row per keyed value under its bar (its own, then each of its masks'): a diamond per key,
 * and a marked row for a value a generator moves. Click a diamond to pick it (the inspector then shows its value and easing), drag it to move it, and
 * press + to add a key at the playhead. Each is one undoable edit.
 */
export function KeyLanes({ id, zoom, width }: { id: string; zoom: number; width: number }) {
  const { state } = useEditor();
  const edit = useEdit();
  const core = usePlayer();
  const time = useCompositionTime();
  const [pick, setPick] = useKeySelection();
  const [drag, setDrag] = useState<Drag | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pressed = useRef<{ element: string; path: string; key: LaneKey; x: number; moved: boolean } | null>(null);
  const lanes = timelineLanesOf(state, id);
  const masks = keyedChildrenOf(state, id);
  const frame = 1 / state.composition.fps;

  // A key picked on another element (or on a mask of another) is not this one's to show.
  const mine = pick === null || pick.element === id || masks.includes(pick.element);
  useEffect(() => {
    if (!mine) setPick(null);
  }, [mine, setPick]);

  const run = (input: ActionInput) => {
    const result = edit.execute(input);
    setError(result.ok ? null : (result.errors?.map((e) => e.message).join("; ") ?? "Refused"));
    return result.ok;
  };

  /** Adds a key at the playhead holding the value there, so the picture does not change until the key is moved. */
  const addAt = (element: string, path: string, lane?: Lane) => {
    const at = keyTime(state, element, path, time);
    const value = valueAt(state, element, path, at, lane);
    if (run({ type: "key/add", params: { id: element, path, at, value: value as never } }))
      setPick({ element, path, at });
  };

  const onDown = (element: string, path: string, key: LaneKey, e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    pressed.current = { element, path, key, x: e.clientX, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const p = pressed.current;
    if (!p) return;
    const dx = e.clientX - p.x;
    if (!p.moved && Math.abs(dx) < SLOP) return;
    p.moved = true;
    setDrag({ element: p.element, path: p.path, at: p.key.at, delta: Math.round(dx / zoom / frame) * frame });
  };
  const onUp = () => {
    const p = pressed.current;
    pressed.current = null;
    if (!p) return;
    if (!p.moved) {
      setPick({ element: p.element, path: p.path, at: p.key.at });
      void core.seekTo(p.key.time);
      return;
    }
    const delta = drag?.delta ?? 0;
    setDrag(null);
    if (delta === 0) return;
    const to = keyTime(state, p.element, p.path, p.key.time + delta);
    if (Math.abs(to - p.key.at) <= 1e-9) return;
    if (run({ type: "key/move", params: { id: p.element, path: p.path, at: p.key.at, to } }))
      setPick({ element: p.element, path: p.path, at: to });
  };

  const fresh = newLanes(state, id, lanesOf(state, id));

  return (
    <>
      {lanes.map((lane) => (
        <div
          key={`${lane.element}/${lane.path}`}
          className="contents"
          data-editor-lane={lane.path}
          data-editor-lane-element={lane.element}
        >
          <div className="sticky left-0 z-10 flex items-center gap-1 truncate border-r bg-muted/40 pr-1 pl-5 text-[11px] text-muted-foreground">
            {/* The last part of the path names it in the room there is (`opacity`, `m1 · opacity`); the whole is the tip. */}
            <span
              className="truncate font-mono"
              title={lane.element === id ? lane.path : `${lane.element} · ${lane.path}`}
            >
              {lane.label}
            </span>
            <button
              type="button"
              aria-label={`Add a key on ${lane.label} at the playhead`}
              data-editor-add-key={lane.path}
              className="ml-auto rounded p-0.5 hover:bg-accent hover:text-accent-foreground"
              onClick={() => addAt(lane.element, lane.path, lane)}
            >
              <Plus className="size-3" />
            </button>
          </div>
          <div className="relative h-6 border-b bg-muted/20" style={{ width }}>
            {lane.generator && (
              <button
                type="button"
                data-editor-generator={lane.path}
                aria-pressed={picks(pick, lane.element, lane.path)}
                title={`${String(lane.generator.type)} on ${lane.path}`}
                className={cn(
                  "absolute inset-y-1 left-0 flex items-center gap-1 rounded-sm border border-dashed px-1.5 text-[10px]",
                  picks(pick, lane.element, lane.path) ? "border-primary text-primary" : "text-muted-foreground",
                )}
                style={{ width }}
                onClick={() => setPick({ element: lane.element, path: lane.path, generator: true })}
              >
                <Waves className="size-3" /> {String(lane.generator.type)}
              </button>
            )}
            {lane.keys.map((key) => {
              const moving = drag?.element === lane.element && drag.path === lane.path && drag.at === key.at;
              const left = (key.time + (moving ? drag.delta : 0)) * zoom;
              const active = picks(pick, lane.element, lane.path, key.at);
              return (
                <button
                  key={key.at}
                  type="button"
                  data-editor-key={`${lane.path}@${key.at}`}
                  aria-pressed={active}
                  aria-label={`Key on ${lane.label} at ${key.at} s`}
                  title={`${key.at} s: ${JSON.stringify(key.value)}${key.easing ? ` (${key.easing})` : ""}`}
                  className={cn(
                    "absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 touch-none border select-none",
                    active ? "border-primary bg-primary" : "border-foreground/60 bg-background hover:bg-accent",
                    moving && "ring-2 ring-ring",
                  )}
                  style={{ left }}
                  onPointerDown={(e) => onDown(lane.element, lane.path, key, e)}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={() => {
                    pressed.current = null;
                    setDrag(null);
                  }}
                />
              );
            })}
          </div>
        </div>
      ))}
      <div className="contents" data-editor-lanes={id}>
        <div className="sticky left-0 z-10 flex items-center border-r bg-muted/40 py-0.5 pr-1 pl-4">
          {fresh.length > 0 && (
            <Select value="" onValueChange={(path) => addAt(id, path)}>
              <SelectTrigger size="sm" className="h-5 w-full text-[11px]" aria-label="Key a value">
                <SelectValue placeholder="+ Key" />
              </SelectTrigger>
              <SelectContent>
                {fresh.map((path) => (
                  <SelectItem key={path} value={path}>
                    {path}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <div className="flex h-6 items-center border-b bg-muted/20 px-2 text-[11px]" style={{ width }}>
          {error && (
            <span className="truncate text-destructive" role="alert">
              {error}
            </span>
          )}
        </div>
      </div>
    </>
  );
}

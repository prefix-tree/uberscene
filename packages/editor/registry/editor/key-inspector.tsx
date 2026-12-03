import { Trash2 } from "lucide-react";

import { useEditor } from "@uberscene/editor";
import { EASINGS } from "@uberscene/kit/schema";
import type { ActionInput } from "@uberscene/sdk";

import { Group, NumberField, Row, TextField } from "./fields";
import { timelineLanesOf } from "./keys";
import { useKeySelection } from "./use-key-selection";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** What a generator holds besides its params: what it moves, and what it is added to. */
const NOT_PARAMS = new Set(["type", "base", "keys"]);

/**
 * The key picked on the timeline, on the element or one of its masks: its value and the easing into it, each change one `key/update`, and a button that
 * removes it. For a value a generator moves, the generator's params instead, each change one `generator/set`.
 */
export function KeyInspector({ id, run }: { id: string; run: (input: ActionInput) => boolean }) {
  const { state } = useEditor();
  const [pick, setPick] = useKeySelection();
  if (!pick) return null;
  const lane = timelineLanesOf(state, id).find((l) => l.element === pick.element && l.path === pick.path);
  if (!lane) return null;

  if ("generator" in pick) {
    const generator = lane.generator;
    if (!generator) return null;
    const set = (next: Record<string, unknown> | null) =>
      run({ type: "generator/set", params: { id: lane.element, path: lane.path, generator: next as never } });
    return (
      <Group title={String(generator.type)}>
        <div
          data-editor-generator-panel={lane.path}
          data-editor-key-element={lane.element}
          className="flex flex-col gap-2"
        >
          <Row label="On" access="literal">
            <span className="truncate font-mono text-xs">{lane.label}</span>
          </Row>
          {Object.entries(generator)
            .filter(([k, v]) => !NOT_PARAMS.has(k) && typeof v === "number")
            .map(([k, v]) => (
              <Row key={k} label={k} access="literal">
                <NumberField name={k} value={v as number} onCommit={(n) => set({ ...generator, [k]: n })} />
              </Row>
            ))}
          <Button
            variant="ghost"
            size="sm"
            className="self-start text-destructive"
            onClick={() => {
              if (set(null)) setPick(null);
            }}
          >
            <Trash2 /> Remove the {String(generator.type)}
          </Button>
        </div>
      </Group>
    );
  }

  const key = lane.keys.find((k) => Math.abs(k.at - pick.at) <= 1e-9);
  if (!key) return null;
  const update = (params: { value?: unknown; easing?: string }) =>
    run({ type: "key/update", params: { id: lane.element, path: lane.path, at: key.at, ...params } as never });
  return (
    <Group title="Key">
      <div
        data-editor-key-panel={`${lane.path}@${key.at}`}
        data-editor-key-element={lane.element}
        className="flex flex-col gap-2"
      >
        <Row label="On" access="literal">
          <span className="truncate font-mono text-xs">{lane.label}</span>
        </Row>
        <Row label="At" access="literal">
          <span className="font-mono text-xs tabular-nums">{key.at} s</span>
        </Row>
        <Row label="Value" access="literal">
          {typeof key.value === "number" ? (
            <NumberField name="value" value={key.value} onCommit={(value) => update({ value })} />
          ) : typeof key.value === "string" ? (
            <TextField label="value" value={key.value} swatch onCommit={(value) => update({ value })} />
          ) : (
            <span className="truncate font-mono text-xs text-muted-foreground">{JSON.stringify(key.value)}</span>
          )}
        </Row>
        <Row label="Easing" access="literal">
          <Select value={key.easing ?? ""} onValueChange={(easing) => update({ easing })}>
            <SelectTrigger size="sm" aria-label="easing">
              <SelectValue placeholder="Linear" />
            </SelectTrigger>
            <SelectContent>
              {EASINGS.map((e) => (
                <SelectItem key={e} value={e}>
                  {e}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Button
          variant="ghost"
          size="sm"
          className="self-start text-destructive"
          onClick={() => {
            if (run({ type: "key/remove", params: { id: lane.element, path: lane.path, at: key.at } })) setPick(null);
          }}
        >
          <Trash2 /> Remove the key
        </Button>
      </div>
    </Group>
  );
}

import { type ReactElement, type ReactNode, useEffect } from "react";

import { Editor as Parts, useEdit, useEditor, useSelection } from "@uberscene/editor";
import { frameStartSeconds, nearestFrame } from "@uberscene/kit/schema";
import { usePlayer } from "@uberscene/player";
import { type Executor, startSeconds } from "@uberscene/sdk";

import { AutoKeyToggle, Handles } from "./handles";
import { Inspector } from "./inspector";
import { keyedChildrenOf } from "./keys";
import { Layers } from "./layers";
import { Source } from "./source";
import { Timeline } from "./timeline";
import { Transport } from "./transport";
import { setAutoKey, useAutoKey } from "./use-auto-key";
import { useKeySelection } from "./use-key-selection";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

export interface VideoEditorProps {
  /** The edits run through it; `collectModule(file)` and the manifest make one. */
  readonly executor: Executor;
  /** The file's text as it was opened. The Source tab shows it with every edit written in. */
  readonly source: string;
  /** What the preview plays: the file's default export, called. */
  readonly element: ReactElement;
  /** Media files by asset id. */
  readonly media?: Readonly<Record<string, Blob | string>>;
  /** The file's name, for the Source tab and its download. */
  readonly name?: string;
  /** Shown at the left of the top bar. */
  readonly title?: ReactNode;
  readonly className?: string;
}

/**
 * A whole editor: layers on the left, the picture and its transport in the middle, the inspector on the right, and
 * the timeline and the file underneath. Every part is a file of its own in components/editor, to rearrange or replace.
 */
export function VideoEditor({
  executor,
  source,
  element,
  media = {},
  name = "video.tsx",
  title,
  className,
}: VideoEditorProps) {
  return (
    <Parts.Root executor={executor} media={media} loop>
      <Shortcuts />
      <div className={cn("flex h-svh flex-col bg-background text-foreground", className)} data-editor="">
        <header className="flex h-11 shrink-0 items-center gap-3 border-b px-4 text-sm">
          <span className="font-medium">{title ?? "UberScene"}</span>
          <span className="font-mono text-xs text-muted-foreground">{name}</span>
        </header>
        <ResizablePanelGroup orientation="vertical" className="min-h-0 flex-1">
          <ResizablePanel defaultSize="62" minSize="30">
            <ResizablePanelGroup orientation="horizontal">
              <ResizablePanel defaultSize="17" minSize="12">
                <Layers />
              </ResizablePanel>
              <ResizableHandle />
              <ResizablePanel defaultSize="58" minSize="30">
                <div className="flex h-full flex-col justify-center gap-3 p-4">
                  <div className="mx-auto flex w-full max-w-4xl items-center justify-end">
                    <AutoKeyToggle />
                  </div>
                  <div className="relative mx-auto w-full max-w-4xl">
                    <div className="overflow-hidden rounded-lg border bg-black">
                      <Parts.Preview element={element} />
                    </div>
                    {/* The frame and grips of the selected overlay, over the picture's own box (inside its border). */}
                    <Handles className="inset-px" />
                  </div>
                  <Transport className="mx-auto w-full max-w-4xl" />
                </div>
              </ResizablePanel>
              <ResizableHandle />
              <ResizablePanel defaultSize="25" minSize="18">
                <Inspector />
              </ResizablePanel>
            </ResizablePanelGroup>
          </ResizablePanel>
          <ResizableHandle />
          <ResizablePanel defaultSize="38" minSize="15">
            <Tabs defaultValue="timeline" className="flex h-full min-h-0 flex-col gap-0">
              <TabsList className="m-1.5 shrink-0">
                <TabsTrigger value="timeline">Timeline</TabsTrigger>
                <TabsTrigger value="source">Source</TabsTrigger>
              </TabsList>
              <TabsContent value="timeline" className="min-h-0 flex-1 border-t">
                <Timeline />
              </TabsContent>
              <TabsContent value="source" className="min-h-0 flex-1 border-t">
                <Source source={source} name={name} />
              </TabsContent>
            </Tabs>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
    </Parts.Root>
  );
}

/**
 * Space plays and pauses; Cmd/Ctrl+Z undoes and Shift+Cmd/Ctrl+Z redoes; Delete removes the key picked on the
 * timeline, or else the selection; the arrows move it by a frame, or a second with Shift; K turns auto-key on or off
 * (handles.tsx). Keys typed into a field are left to the field.
 */
function Shortcuts() {
  const core = usePlayer();
  const { state } = useEditor();
  const [selected, select] = useSelection();
  const edit = useEdit();
  const [pick, setPick] = useKeySelection();
  const [autoKey] = useAutoKey();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      // Keys a focused control uses itself are its own: arrows move between tabs, resize handles and toggles.
      if (
        target?.closest(
          "input, textarea, select, [contenteditable], [role=slider], [role=combobox], [role=tab], [role=separator], [role=listbox], [role=option], [role=radio], [role=menuitem]",
        )
      )
        return;
      const mod = e.metaKey || e.ctrlKey;
      const item = selected ? state.items.get(selected) : undefined;
      if (e.key === " " && !target?.closest("button")) {
        e.preventDefault();
        void core.toggle();
      } else if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) edit.redo();
        else edit.undo();
      } else if (!mod && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAutoKey(!autoKey);
      } else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        pick &&
        "at" in pick &&
        selected &&
        (pick.element === selected || keyedChildrenOf(state, selected).includes(pick.element))
      ) {
        // A key picked on the timeline, the element's own or a mask's, goes, not its element.
        e.preventDefault();
        const result = edit.execute({ type: "key/remove", params: { id: pick.element, path: pick.path, at: pick.at } });
        if (result.ok) setPick(null);
      } else if ((e.key === "Delete" || e.key === "Backspace") && item) {
        e.preventDefault();
        const result = edit.execute({ type: "element/remove", params: { id: item.id } });
        if (result.ok) select(null);
      } else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && item) {
        e.preventDefault();
        // In whole frames, on each frame's exact start: three frames from 1 s at 30 fps is 1.1 s, not 1.099, and frame 2
        // is 0.0666…, not 0.066667, which is in frame 3. The edit writes it to the file without float noise.
        const { fps, rate } = state.composition;
        const frames = Math.round(e.shiftKey ? fps : 1) * (e.key === "ArrowLeft" ? -1 : 1);
        const start = frameStartSeconds(Math.max(0, nearestFrame(startSeconds(item), rate) + frames), rate);
        edit.execute({ type: "clip/move", params: { id: item.id, place: { start } } });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [core, state, selected, select, edit, pick, setPick, autoKey]);
  return null;
}

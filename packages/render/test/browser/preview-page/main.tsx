// The preview as a page shows it: the real <Player>, not the export's, for the browser tests of what the preview
// draws (motion blur paused and playing, a nested composition). The test serves the file's source and its media; the
// page plays it.
import "@uberscene/player/fonts.css";

import { createRef } from "react";
import { createRoot } from "react-dom/client";

import { installFreeCodeLibraries } from "@uberscene/graphics/libraries";
import { Player, type PlayerRef } from "@uberscene/player";
import { type AssetManifest, collectModule, loadModule, resolve } from "@uberscene/sdk";

export interface PreviewApi {
  /** Pauses at `t`, waits for the blurred frame, and returns what the player shows as a PNG data URL. */
  paused(t: number): Promise<string>;
  /** Plays from `from` for `ms`, then returns the footage canvas as a PNG data URL and the frame times it saw. */
  playing(
    from: number,
    ms: number,
  ): Promise<{ readonly png: string; readonly frameMs: readonly number[]; readonly paintMs: readonly number[] }>;
  /**
   * Pauses at `t` and, once that frame is drawn, says where the composition is on the page, for a screenshot of what
   * the player shows there: its canvases and the overlays over them.
   */
  still(
    t: number,
  ): Promise<{ readonly x: number; readonly y: number; readonly width: number; readonly height: number }>;
  /** Whether the player shows a blurred frame now. */
  blurShown(): boolean;
  /** Moves the play head to `t` and says at once whether a blurred frame is still shown. */
  seekShown(t: number): Promise<boolean>;
}

declare global {
  interface Window {
    __preview?: PreviewApi;
    __previewError?: string;
  }
}

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

async function start(): Promise<void> {
  const job = (await (await fetch("/job.json")).json()) as {
    source: string;
    manifest: AssetManifest;
    /** The local files the file imports, by path, when it imports any. */
    files?: Record<string, string>;
  };
  const mod = loadModule(job.source, {
    imports: installFreeCodeLibraries(),
    ...(job.files ? { files: job.files } : {}),
  });
  const props = { ...(mod.defaults ?? {}) };
  const state = resolve(collectModule(mod as never, props), job.manifest);
  const media = {
    resolve: async (id: string) => ({
      kind: "blob" as const,
      blob: await (await fetch(`/media/${encodeURIComponent(id)}`)).blob(),
    }),
  };
  const ref = createRef<PlayerRef>();
  createRoot(document.getElementById("root") as HTMLDivElement).render(
    <Player ref={ref} state={state} element={mod.default(props)} media={media} fit="none" controls={false} />,
  );
  while (!ref.current) await tick();
  const core = ref.current.core;
  const shown = (): HTMLCanvasElement =>
    (document.querySelector("canvas[data-blur-surface]") as HTMLCanvasElement | null) ??
    (document.querySelector("canvas[data-kind=composition]") as HTMLCanvasElement);
  window.__preview = {
    async paused(t) {
      await core.seekTo(t);
      const until = performance.now() + 30_000;
      while (!core.blurShown) {
        if (performance.now() > until) throw new Error("no blurred frame within 30 s");
        await new Promise((r) => setTimeout(r, 20));
      }
      return shown().toDataURL("image/png");
    },
    async playing(from, ms) {
      await core.seekTo(from);
      const frameMs: number[] = [];
      let last = performance.now();
      const off = core.addEventListener("frameupdate", () => {
        const now = performance.now();
        frameMs.push(now - last);
        last = now;
      });
      // How long each tick that drew a new frame took, from the request to the paint.
      const paintMs: number[] = [];
      const compositor = core.compositor;
      const tick = compositor.tick.bind(compositor);
      compositor.tick = (t, opts) => {
        const start = performance.now();
        const before = compositor.renderedFrame;
        return tick(t, opts).then(() => {
          if (compositor.renderedFrame !== before) paintMs.push(performance.now() - start);
        });
      };
      await core.play();
      await new Promise((r) => setTimeout(r, ms));
      compositor.tick = tick;
      // Read while playing: the canvas holds the last frame it averaged.
      const png = (document.querySelector("canvas[data-kind=composition]") as HTMLCanvasElement).toDataURL("image/png");
      core.pause();
      off();
      return { png, frameMs, paintMs };
    },
    async still(t) {
      await core.seekTo(t);
      // Two frames of the page: the overlays React drew for this time are laid out and painted.
      for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r));
      const { x, y, width, height } = shown().getBoundingClientRect();
      return { x, y, width, height };
    },
    blurShown: () => core.blurShown,
    async seekShown(t) {
      const seeking = core.seekTo(t);
      const now = core.blurShown;
      await seeking;
      return now;
    },
  };
}

start().catch((error: unknown) => {
  window.__previewError = error instanceof Error ? (error.stack ?? error.message) : String(error);
});

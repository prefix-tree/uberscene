import { type MotionBlur, motionBlurOf } from "@uberscene/kit/schema";
import { hasProp, type Placement, type ResolvedState } from "@uberscene/sdk/resolver";

import { AudioEngine } from "./audio/audio-engine";
import { WebAudioOutput } from "./audio/web-audio-output";
import { AudioContextClock } from "./clock/audio-clock";
import { PerformanceClock } from "./clock/clock";
import { Transport } from "./clock/transport";
import { MAX_OPEN_AUDIO, MAX_RATE, MIN_RATE, SETTLE_MS } from "./constants";
import { AssetSources } from "./media/asset-sources";
import { loadFileFonts } from "./media/fonts";
import { defaultCreateCanvas } from "./media/frame-source";
import { mediabunnyAudioSourceFactory } from "./media/mediabunny-audio-source";
import { mediabunnyFrameSourceFactory } from "./media/mediabunny-frame-source";
import { MediabunnyInputs } from "./media/mediabunny-input";
import { toResolver } from "./media/resolver";
import { ShaderTextures } from "./media/shader-textures";
import type { ResolveNested } from "./model/frame-plan";
import { frameIndex, frameTime, timecode } from "./model/time";
import { makeNestedResolver } from "./nested";
import { htmlInCanvas } from "./react/html-in-canvas";
import type { BlurSurface } from "./render/blur-surface";
import { Compositor } from "./render/compositor";
import { blurredFrame, playingShutter } from "./render/shutter";
import type {
  AnyCanvas,
  AudioOutput,
  AudioSource,
  AudioSourceFactory,
  Clock,
  CreateCanvas,
  Ctx2D,
  FrameSourceFactory,
  MediaHandle,
  MediaResolver,
  PlayerErrorEvent,
  PlayerEvents,
} from "./types";
import { devWarn } from "./warn";

export interface CaptureSheetOptions {
  /** Cells per row; default 4, never more than the number of times. */
  readonly columns?: number;
  /** Cell width in pixels; default the composition width capped at 320. Height follows the aspect ratio. */
  readonly cellWidth?: number;
  /** Draw a `mm:ss:ff` label in each cell; default true. */
  readonly labels?: boolean;
}

export interface PlayerOptions {
  readonly state: ResolvedState;
  readonly media: MediaResolver | Readonly<Record<string, Blob | string>>;
  readonly audioContext?: AudioContext | undefined;
  readonly loop?: boolean | undefined;
  readonly initiallyMuted?: boolean | undefined;
  readonly playbackRate?: number | undefined;
  /** Load the file's fonts (`state.fonts`) into the page; default true. The export page loads them itself. */
  readonly loadFonts?: boolean | undefined;
  /**
   * Re-render overlays for every change of time, not once per frame; default false. The export sets it to draw the
   * moments inside a frame that motion blur averages.
   */
  readonly exactTime?: boolean | undefined;
  /**
   * Motion blur in the preview, for a file with `<Composition motionBlur>`; default true. Paused, the frame is drawn
   * as the export draws it (every sample, HTML-in-Canvas); playing, the canvas averages up to `PLAYING_SAMPLES`
   * moments of the footage and the overlays drawn into it. False keeps the preview sharp, for speed; the export sets
   * it, as it draws the blur itself.
   */
  readonly previewMotionBlur?: boolean | undefined;
  readonly resolveNested?: ResolveNested | undefined;
  /** Test seams; the browser defaults are the audio-context clock, Web Audio and mediabunny. */
  readonly clock?: Clock | undefined;
  readonly audioOutput?: AudioOutput | undefined;
  readonly toContextTime?: ((clockTime: number) => number) | undefined;
  readonly frameSourceFactory?: FrameSourceFactory | undefined;
  readonly audioSourceFactory?: AudioSourceFactory | undefined;
  readonly createCanvas?: CreateCanvas | undefined;
  /** How the paused preview makes its blurred frame; default `blurredFrame`, which needs a browser. */
  readonly blurredFrame?: typeof blurredFrame | undefined;
  readonly raf?: ((cb: () => void) => number) | undefined;
  readonly cancelRaf?: ((id: number) => void) | undefined;
  readonly setInterval?: ((fn: () => void, ms: number) => unknown) | undefined;
  readonly clearInterval?: ((id: unknown) => void) | undefined;
  readonly setTimeout?: ((fn: () => void, ms: number) => unknown) | undefined;
  readonly clearTimeout?: ((id: unknown) => void) | undefined;
}

export interface TimeSnapshot {
  readonly time: number;
  readonly frame: number;
}

type Listener<K extends keyof PlayerEvents> = (e: PlayerEvents[K]) => void;

/**
 * The framework-free player: owns the transport, the compositor (canvas),
 * the audio engine and the media sources. React's `<Player>` is a thin
 * wrapper over it; a headless exporter can drive `renderFrame` directly.
 */
export class PlayerCore {
  private _state: ResolvedState;
  private readonly media: MediaResolver;
  private readonly clock: Clock;
  private readonly transport: Transport;
  readonly compositor: Compositor;
  private readonly engine: AudioEngine;
  private readonly sources: AssetSources;
  private readonly inputs: MediabunnyInputs | null;
  private readonly audioContext: AudioContext | null;
  /** Whether the player made `audioContext` (and so closes it on dispose), rather than being given it. */
  private readonly ownsAudioContext: boolean;
  private readonly audioSources = new Map<string, Promise<AudioSource>>();
  private readonly listeners = new Map<keyof PlayerEvents, Set<Listener<keyof PlayerEvents>>>();
  private readonly timeListeners = new Set<() => void>();
  private readonly createCanvas: CreateCanvas;
  private readonly raf: (cb: () => void) => number;
  private readonly cancelRaf: (id: number) => void;
  private rafId: number | null = null;
  private readonly setTimeoutFn: (fn: () => void, ms: number) => unknown;
  private readonly clearTimeoutFn: (id: unknown) => void;
  private settleTimer: unknown = null;
  private seekGeneration = 0;
  private snapshot: TimeSnapshot = { time: 0, frame: 0 };
  private _muted: boolean;
  private _volume = 1;
  private disposed = false;
  private fonts: Promise<void> = Promise.resolve();
  private fontsOf: ResolvedState["fonts"] | null = null;
  private readonly fontsWanted: boolean;
  /** The pictures of the overlays drawn into the canvas, by id, as the DOM layer last drew them; the canvas paints these. */
  private readonly overlayPictures = new Map<string, AnyCanvas>();
  /** Every picture handed over, the hidden ones (`hideOverlay`) too. */
  private readonly handedPictures = new Map<string, AnyCanvas>();
  private readonly hiddenOverlays = new Set<string>();
  /** The moment each overlay's picture was drawn at, once the canvas has painted it. */
  private readonly pictureTimes = new Map<string, number>();
  /**
   * Resolves the scene a `<Nested of>` draws, once per scene and the `props` it is called with: what the compositor
   * paints its footage from, and what the DOM layer draws its overlays from, so both read the same state object.
   */
  readonly resolveNested: ResolveNested;
  /** The time the overlays are drawn at: the play head, or a moment inside its frame while a blurred frame is made. */
  private drawnTime = 0;
  private readonly drawnListeners = new Set<() => void>();
  private _previewMotionBlur: boolean;
  private readonly makeBlurred: typeof blurredFrame;
  /** Where the paused preview shows its blurred frame (`attachBlurSurface`). */
  private surface: BlurSurface | null = null;
  /** Set while the paused preview captures the moments of its blurred frame. */
  private blurring = false;
  /** Bumped by every change that makes a blurred frame stale: one being made for an older generation is dropped. */
  private blurGeneration = 0;
  private blurTimer: unknown = null;

  constructor(options: PlayerOptions) {
    this._state = options.state;
    this.media = toResolver(options.media);
    const comp = options.state.composition;
    const wantsBrowserAudio = !options.audioOutput || !options.clock || !options.audioSourceFactory;
    // A context the player makes is the player's to close; one passed in belongs to the caller.
    this.ownsAudioContext = !options.audioContext && wantsBrowserAudio && typeof AudioContext !== "undefined";
    this.audioContext = this.ownsAudioContext
      ? new AudioContext({ sampleRate: sampleRateOf(options.state.items.get(comp.id)) })
      : (options.audioContext ?? null);
    const audioClock = this.audioContext && !options.clock ? new AudioContextClock(this.audioContext) : null;
    this.clock = options.clock ?? audioClock ?? new PerformanceClock();
    const toContextTime =
      options.toContextTime ?? (audioClock ? (t: number) => audioClock.toContextTime(t) : (t: number) => t);
    this.transport = new Transport(this.clock, comp.duration);
    this.transport.loop = options.loop ?? false;
    if (options.playbackRate !== undefined) this.transport.setRate(options.playbackRate);
    this.raf = options.raf ?? ((cb) => requestAnimationFrame(cb));
    this.cancelRaf = options.cancelRaf ?? ((id) => cancelAnimationFrame(id));
    this.setTimeoutFn = options.setTimeout ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimeoutFn = options.clearTimeout ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
    const createCanvas = options.createCanvas ?? defaultCreateCanvas;
    this.createCanvas = createCanvas;
    this.inputs = options.frameSourceFactory && options.audioSourceFactory ? null : new MediabunnyInputs();
    const frameSourceFactory = options.frameSourceFactory ?? mediabunnyFrameSourceFactory(this.inputs!, createCanvas);
    const audioSourceFactory = options.audioSourceFactory ?? mediabunnyAudioSourceFactory(this.inputs!);
    const resolveNested = options.resolveNested ?? makeNestedResolver(() => this._state);
    this.resolveNested = resolveNested;
    this.sources = new AssetSources({
      media: this.media,
      manifest: options.state.manifest,
      frameSourceFactory,
      clock: this.clock,
      onError: (e) => this.emit("error", e),
      scene: (assetId) => this._state.scenes?.get(assetId),
    });
    this.compositor = new Compositor(options.state, {
      sources: this.sources,
      createCanvas,
      textures: new ShaderTextures(this.media, (asset, error) =>
        this.emit("error", { asset, error: new Error(`texture ${asset}: ${error.message}`), fatal: false }),
      ),
      resolveNested,
      overlays: this.overlayPictures,
      // The moments of a blurred frame are drawn, not published: the play head stays where it is.
      onFrame: (time, frame) => (this.blurring ? this.drawAt(time) : this.publish(time, frame)),
      onError: (e) => this.emit("error", e),
    });
    this.compositor.setRate(this.transport.rate);
    const output = options.audioOutput ?? (this.audioContext ? new WebAudioOutput(this.audioContext) : null);
    if (!output) throw new Error("PlayerCore needs an AudioOutput: no AudioContext in this environment");
    this.engine = new AudioEngine({
      output,
      transport: this.transport,
      toContextTime,
      state: () => this._state,
      resolveNested,
      audioSource: (assetId) => this.audioSource(assetId, audioSourceFactory),
      setInterval: options.setInterval ?? ((fn, ms) => setInterval(fn, ms)),
      clearInterval: options.clearInterval ?? ((id) => clearInterval(id as ReturnType<typeof setInterval>)),
      onError: (e) => this.emit("error", e),
    });
    this._muted = options.initiallyMuted ?? false;
    this.engine.setMaster(this._volume, this._muted);
    this.fontsWanted = options.loadFonts ?? true;
    this._exactTime = options.exactTime ?? false;
    this._previewMotionBlur = options.previewMotionBlur ?? true;
    this.makeBlurred = options.blurredFrame ?? blurredFrame;
    this.loadFonts(options.state);
  }

  private readonly _exactTime: boolean;
  /** Overlays follow every change of time, not each frame (`exactTime`, and while a blurred frame is made). */
  get exactTime(): boolean {
    return this._exactTime || this.blurring;
  }

  /** Whether the preview draws the file's motion blur (`PlayerOptions.previewMotionBlur`). */
  get previewMotionBlur(): boolean {
    return this._previewMotionBlur;
  }
  set previewMotionBlur(on: boolean) {
    if (on === this._previewMotionBlur) return;
    this._previewMotionBlur = on;
    this.syncShutter();
    this.emit("previewmotionblur", { enabled: on });
    if (this.transport.playing || this.disposed) return;
    if (!on && motionBlurOf(this._state)) void this.compositor.tick(this.transport.time(), { wait: true });
    this.refreshBlur();
  }

  /** Resolves once the file's fonts (`state.fonts`) have loaded; a face that fails is reported as an error event. */
  get fontsReady(): Promise<void> {
    return this.fonts;
  }

  private loadFonts(state: ResolvedState): void {
    if (!this.fontsWanted || state.fonts === this.fontsOf) return;
    this.fontsOf = state.fonts;
    this.fonts = loadFileFonts(state.fonts, this.media, (family, error) =>
      this.emit("error", { error: new Error(`font "${family}": ${error.message}`), fatal: false }),
    );
  }

  get state(): ResolvedState {
    return this._state;
  }
  get duration(): number {
    return this.transport.duration;
  }
  get playbackRate(): number {
    return this.transport.rate;
  }
  set playbackRate(rate: number) {
    const r = Math.min(MAX_RATE, Math.max(MIN_RATE, rate));
    if (r === this.transport.rate) return;
    this.transport.setRate(r);
    this.compositor.setRate(r);
    if (this.transport.playing) this.engine.reseek();
    this.emit("ratechange", { rate: r });
  }
  get loop(): boolean {
    return this.transport.loop;
  }
  set loop(v: boolean) {
    this.transport.loop = v;
  }
  get muted(): boolean {
    return this._muted;
  }
  set muted(v: boolean) {
    if (v === this._muted) return;
    this._muted = v;
    this.engine.setMaster(this._volume, v);
    this.emit("volumechange", { volume: this._volume, muted: v });
  }
  get volume(): number {
    return this._volume;
  }
  set volume(v: number) {
    const vol = Math.min(1, Math.max(0, v));
    if (vol === this._volume) return;
    this._volume = vol;
    this.engine.setMaster(vol, this._muted);
    this.emit("volumechange", { volume: vol, muted: this._muted });
  }

  /** The media handle for an asset id, for DOM elements that show images. */
  resolveMedia(assetId: string): Promise<MediaHandle> {
    return this.media.resolve(assetId);
  }

  getCurrentTime(): number {
    return this.transport.time();
  }
  getCurrentFrame(): number {
    return frameIndex(this.transport.time(), this._state.composition.rate);
  }
  isPlaying(): boolean {
    return this.transport.playing;
  }
  getTime(): TimeSnapshot {
    return this.snapshot;
  }

  async play(): Promise<void> {
    // An empty composition has nothing to play: no frame loop, no audio timer, a play button that stays off.
    if (this.disposed || this.transport.playing || this.duration <= 0) return;
    const t = this.transport.time() >= this.duration ? 0 : this.transport.time();
    await this.engine.prime(t);
    if (this.disposed || this.transport.playing) return;
    if (this.transport.time() >= this.duration) {
      this.transport.seek(0);
      await this.compositor.seek(0);
    }
    this.transport.play();
    this.dropBlur();
    this.syncShutter();
    this.engine.start();
    this.startLoop();
    this.emit("play", { time: this.transport.time() });
  }

  pause(): void {
    if (!this.transport.playing) return;
    this.transport.pause();
    this.engine.stop();
    this.stopLoop();
    this.stoppedPlaying();
    this.emit("pause", { time: this.transport.time() });
  }

  toggle(): Promise<void> {
    if (this.transport.playing) {
      this.pause();
      return Promise.resolve();
    }
    return this.play();
  }

  /** Jump to `time` and draw its exact frame before resolving, playing or not. */
  async seekTo(time: number): Promise<void> {
    if (this.disposed) return;
    const generation = ++this.seekGeneration;
    this.dropBlur();
    this.transport.seek(time);
    const t = this.transport.time();
    if (this.transport.playing) this.engine.reseek();
    await this.compositor.seek(t);
    // A slower, older decode must not repaint or publish over a newer scrub position.
    if (this.disposed || generation !== this.seekGeneration) return;
    await this.compositor.tick(t, { wait: true });
    if (this.disposed || generation !== this.seekGeneration) return;
    this.publish(t, frameIndex(t, this._state.composition.rate));
    this.emit("seeked", { time: t });
    this.refreshBlur();
  }

  seekToFrame(frame: number): Promise<void> {
    return this.seekTo(frameTime(frame, this._state.composition.rate));
  }

  /** Draw `time` without moving the transport; decoders return to the play head afterwards. */
  async renderFrame(time: number): Promise<void> {
    if (this.disposed) return;
    const t = Math.min(this.duration, Math.max(0, time));
    await this.compositor.seek(t);
    await this.compositor.tick(t, { wait: true });
    if (this.transport.playing) await this.compositor.seek(this.transport.time());
  }

  /**
   * A contact sheet of the canvas plane at `times`: each cell is `renderFrame`
   * of that time with a timecode label, laid out `columns` wide. The way an
   * agent or a test looks at the result without exporting. DOM overlays
   * (titles, shapes, Layer interiors) are not on the canvas and do not appear.
   */
  async captureSheet(times: readonly number[], options: CaptureSheetOptions = {}): Promise<AnyCanvas> {
    const comp = this._state.composition;
    const count = times.length;
    const columns = Math.max(1, Math.min(Math.floor(options.columns ?? 4), Math.max(1, count)));
    const cellWidth = Math.max(1, Math.round(options.cellWidth ?? Math.min(comp.width, DEFAULT_SHEET_CELL_WIDTH)));
    const cellHeight = Math.max(1, Math.round((cellWidth * comp.height) / comp.width));
    const rows = Math.max(1, Math.ceil(count / columns));
    const sheet = this.createCanvas(columns * cellWidth, rows * cellHeight);
    const ctx = sheet.getContext("2d") as Ctx2D | null;
    const scratch = this.createCanvas(comp.width, comp.height);
    const scratchCtx = scratch.getContext("2d") as Ctx2D | null;
    if (!ctx || !scratchCtx) throw new Error("captureSheet: no 2d context");
    const previous = this.compositor.attachedContext;
    this.compositor.attach(scratchCtx);
    try {
      for (let i = 0; i < count; i++) {
        const t = times[i]!;
        await this.renderFrame(t);
        const x = (i % columns) * cellWidth;
        const y = Math.floor(i / columns) * cellHeight;
        ctx.drawImage(scratch, x, y, cellWidth, cellHeight);
        if (options.labels !== false)
          drawLabel(ctx, timecode(Math.min(this.duration, Math.max(0, t)), comp.rate), x, y, cellWidth, cellHeight);
      }
    } finally {
      this.compositor.attach(previous);
      if (previous && !this.disposed && !this.transport.playing)
        void this.compositor.tick(this.transport.time(), { wait: true });
    }
    return sheet;
  }

  /**
   * The editor pushes a new resolve on every drag step. Decoders of the same
   * asset keep their frames and take the new trim; a paused preview paints at
   * once with what is decoded and fetches the exact frame after the gesture
   * has been quiet for `SETTLE_MS`.
   */
  setState(state: ResolvedState): void {
    this._state = state;
    this.loadFonts(state);
    this.transport.duration = state.composition.duration;
    this.compositor.setState(state);
    // A blurred frame of the state before is stale at once.
    this.dropBlur();
    if (this.transport.playing) {
      this.engine.refresh();
      return;
    }
    void this.compositor.tick(this.transport.time(), { wait: false });
    if (this.settleTimer !== null) this.clearTimeoutFn(this.settleTimer);
    this.settleTimer = this.setTimeoutFn(() => {
      this.settleTimer = null;
      if (!this.disposed && !this.transport.playing)
        void this.compositor.tick(this.transport.time(), { wait: true }).then(() => this.refreshBlur());
    }, SETTLE_MS);
  }

  /**
   * The canvas the footage is painted on. A file that writes an overlay track between two footage tracks needs a
   * canvas for each run of footage (`trackBands(state).count`): attach the ones above the first with their `band`,
   * and stack them with the overlays between. With only the first attached, all footage is painted on it.
   */
  attachCanvas(canvas: HTMLCanvasElement | OffscreenCanvas | null, band = 0): void {
    const ctx = canvas ? (canvas.getContext("2d") as Ctx2D | null) : null;
    if (canvas) {
      canvas.width = this._state.composition.width;
      canvas.height = this._state.composition.height;
    }
    this.compositor.attach(ctx, band);
    if (ctx && !this.transport.playing) void this.compositor.tick(this.transport.time(), { wait: true });
  }

  /**
   * The picture of an overlay drawn into the canvas (a blended or masked title): the whole frame as the DOM layer drew
   * it at composition time `time`, which the canvas then paints with its blend, mask, vignette and grain. Repaints
   * that moment with it; resolves once painted, so an export holds its frame until then. `null` forgets it.
   */
  setOverlayPicture(id: string, picture: AnyCanvas | null, time?: number): Promise<void> {
    if (picture) this.handedPictures.set(id, picture);
    else this.handedPictures.delete(id);
    this.syncPicture(id);
    if (!picture) this.pictureTimes.delete(id);
    if (this.disposed || time === undefined) return Promise.resolve();
    return this.compositor.tick(time, { wait: true, exact: this.exactTime }).then(() => {
      if (this.handedPictures.get(id) === picture) this.pictureTimes.set(id, time);
    });
  }

  /**
   * Whether the canvas, as last painted at `time`, holds the picture of that moment for every overlay it draws into
   * it: what a capture of another moment waits for, so no cell shows an overlay's picture from the moment before.
   */
  overlayPicturesAt(time: number): boolean {
    const plan = this.compositor.lastPlanBuilt;
    if (!plan || plan.time !== time) return false;
    return plan.ops.every(
      (op) => op.kind !== "overlay" || this.hiddenOverlays.has(op.id) || this.pictureTimes.get(op.id) === time,
    );
  }

  /**
   * Leaves an overlay drawn into the canvas out of the canvas, or puts it back: for a picture without it (a contact
   * sheet's "without" cell), where hiding its DOM hides nothing. Repaints the moment shown.
   */
  hideOverlay(id: string, hidden: boolean): Promise<void> {
    if (hidden) this.hiddenOverlays.add(id);
    else this.hiddenOverlays.delete(id);
    this.syncPicture(id);
    if (this.disposed) return Promise.resolve();
    this.dropBlur();
    return this.compositor
      .tick(this.snapshot.time, { wait: true, exact: this.exactTime })
      .then(() => this.refreshBlur());
  }

  private syncPicture(id: string): void {
    const picture = this.handedPictures.get(id);
    if (picture && !this.hiddenOverlays.has(id)) this.overlayPictures.set(id, picture);
    else this.overlayPictures.delete(id);
  }

  addEventListener<K extends keyof PlayerEvents>(type: K, fn: Listener<K>): () => void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn as Listener<keyof PlayerEvents>);
    return () => this.removeEventListener(type, fn);
  }

  removeEventListener<K extends keyof PlayerEvents>(type: K, fn: Listener<K>): void {
    this.listeners.get(type)?.delete(fn as Listener<keyof PlayerEvents>);
  }

  /**
   * The canvas the paused preview shows its motion blur on, with the player's layers as its child (`BlurSurface`);
   * `<PlayerView>` attaches one where the browser has HTML-in-Canvas and the file has `motionBlur`. Null detaches it.
   */
  attachBlurSurface(surface: BlurSurface | null): void {
    if (surface === this.surface) return;
    this.dropBlur();
    this.surface?.dispose();
    this.surface = surface;
    this.refreshBlur();
  }

  /** Sizes the blur surface to its box (CSS pixels times the screen's density) and makes its blurred frame again. */
  fitBlurSurface(width: number, height: number): void {
    if (this.surface?.fit(width, height)) this.refreshBlur();
  }

  /** Whether a blurred frame of the paused play head is shown (the surface's picture is not the live layers). */
  get blurShown(): boolean {
    return this.surface?.mode === "blurred";
  }

  /** The time the overlays are drawn at: the play head's, or a moment of the shutter while a blurred frame is made. */
  getDrawnTime(): number {
    return this.drawnTime;
  }

  /** For `useSyncExternalStore`: notified when the time the overlays are drawn at changes (`getDrawnTime`). */
  subscribeDrawn(fn: () => void): () => void {
    this.drawnListeners.add(fn);
    return () => {
      this.drawnListeners.delete(fn);
    };
  }

  /** For `useSyncExternalStore`: notified once per painted frame and on every seek. */
  subscribeTime(fn: () => void): () => void {
    this.timeListeners.add(fn);
    return () => {
      this.timeListeners.delete(fn);
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.pause();
    this.disposed = true;
    if (this.settleTimer !== null) this.clearTimeoutFn(this.settleTimer);
    this.settleTimer = null;
    this.dropBlur();
    this.surface?.dispose();
    this.surface = null;
    this.drawnListeners.clear();
    this.engine.dispose();
    this.compositor.dispose();
    this.sources.dispose();
    for (const p of this.audioSources.values()) void p.then((s) => s.close()).catch(() => undefined);
    this.audioSources.clear();
    this.inputs?.dispose();
    // Each live context holds an audio thread, and browsers cap how many a page may open: a player remounted for
    // every media change or project would run out.
    if (this.ownsAudioContext) void this.audioContext?.close().catch(() => undefined);
    this.listeners.clear();
    this.timeListeners.clear();
  }

  private startLoop(): void {
    if (this.rafId !== null) return;
    const tick = (): void => {
      this.rafId = null;
      if (this.disposed || !this.transport.playing) return;
      const result = this.transport.check();
      const t = this.transport.time();
      if (result === "ended") {
        this.engine.stop();
        this.syncShutter();
        void this.compositor.tick(t, { wait: true }).then(() => {
          this.emit("ended", { time: t });
          this.refreshBlur();
        });
        return;
      }
      if (result === "looped") {
        void this.compositor.seek(t);
        this.engine.reseek();
      }
      void this.compositor.tick(t, { wait: false });
      this.rafId = this.raf(tick);
    };
    this.rafId = this.raf(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) this.cancelRaf(this.rafId);
    this.rafId = null;
  }

  /** The file's motion blur, when the preview draws it. */
  private blurWanted(): MotionBlur | null {
    return this._previewMotionBlur ? motionBlurOf(this._state) : null;
  }

  /** While playing a file with motion blur, the canvas averages a few moments of each frame itself. */
  private syncShutter(): void {
    const on = this.transport.playing && this._previewMotionBlur;
    this.compositor.setShutter(
      on
        ? (t) => {
            const blur = motionBlurOf(this._state);
            return blur ? playingShutter(this._state, t, blur) : [];
          }
        : null,
    );
  }

  /** Playback stopped: the canvas paints the one moment again, sharp, and the paused preview's blur is made. */
  private stoppedPlaying(): void {
    this.syncShutter();
    if (!motionBlurOf(this._state) || this.disposed) return;
    const t = this.transport.time();
    void this.compositor.tick(t, { wait: true }).then(() => this.refreshBlur());
  }

  /** Takes a blurred frame away, and stops one being made: the play head, the state or the picture changed. */
  private dropBlur(): void {
    this.blurGeneration++;
    this.blurring = false;
    if (this.blurTimer !== null) this.clearTimeoutFn(this.blurTimer);
    this.blurTimer = null;
    this.surface?.live();
  }

  /**
   * Drops the blurred frame and, paused, makes a new one of the play head once things have been quiet for
   * `SETTLE_MS` (a scrub or a drag makes it once, at its end).
   */
  private refreshBlur(): void {
    this.dropBlur();
    if (this.disposed || this.transport.playing || !this.blurWanted()) return;
    if (!this.surface) {
      if (!htmlInCanvas())
        devWarn(
          "motion-blur-preview",
          "the file has motionBlur; this browser has no HTML-in-Canvas (Chrome's CanvasDrawElement feature), so the paused preview shows it sharp (the export draws it)",
        );
      return;
    }
    const generation = this.blurGeneration;
    this.blurTimer = this.setTimeoutFn(() => {
      this.blurTimer = null;
      void this.makeBlur(generation);
    }, SETTLE_MS);
  }

  /**
   * The paused play head with motion blur, as the export draws it (`blurredFrame`): every moment of the shutter is
   * drawn by the live layers and captured into the surface, which keeps showing the frame before until the average is
   * ready, then shows it. Anything that moves the play head, plays, or changes the state on the way stops it.
   */
  private async makeBlur(generation: number): Promise<void> {
    const surface = this.surface;
    const blur = this.blurWanted();
    const going = () => generation === this.blurGeneration && !this.disposed && !this.transport.playing;
    if (!surface || !blur || !going()) return;
    const t = this.transport.time();
    surface.hold();
    this.blurring = true;
    let image: ImageData | null = null;
    try {
      image = await this.makeBlurred(this, this._state, t, blur, {
        root: surface.root,
        ctx: surface.ctx,
        going,
        afterRead: () => surface.restore(),
      });
    } catch (error) {
      devWarn(
        "motion-blur-preview-failed",
        `the paused preview could not draw the motion blur, so it shows the frame sharp: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      if (generation === this.blurGeneration) this.blurring = false;
    }
    if (image && going()) surface.show(image);
    else if (generation === this.blurGeneration) surface.live();
    // The live layers beneath go back to the play head, unless something has moved it and draws it already.
    if (this.disposed || this.transport.playing || this.transport.time() !== t) return;
    await this.compositor.tick(t, { wait: true });
    if (!this.disposed && !this.transport.playing && this.transport.time() === t)
      this.publish(t, frameIndex(t, this._state.composition.rate));
  }

  /** The overlays draw `time`; the play head is not moved. */
  private drawAt(time: number): void {
    if (time === this.drawnTime) return;
    this.drawnTime = time;
    for (const fn of this.drawnListeners) fn();
  }

  private publish(time: number, frame: number): void {
    this.drawAt(time);
    if (this.snapshot.time === time && this.snapshot.frame === frame) return;
    this.snapshot = { time, frame };
    for (const fn of this.timeListeners) fn();
    this.emit("frameupdate", { time, frame });
  }

  private emit<K extends keyof PlayerEvents>(type: K, event: PlayerEvents[K]): void {
    const set = this.listeners.get(type);
    if (!set) return;
    for (const fn of [...set]) (fn as Listener<K>)(event);
  }

  /**
   * The asset's audio source, opened once and shared. One that opens but cannot be decoded is closed; a failed open is
   * forgotten, so the next request tries again (a network hiccup does not silence the asset until a remount); and past
   * MAX_OPEN_AUDIO the source asked for longest ago is closed.
   */
  private audioSource(assetId: string, factory: AudioSourceFactory): Promise<AudioSource> {
    let p = this.audioSources.get(assetId);
    if (p) {
      // Asked for again: last in the order the oldest is closed from.
      this.audioSources.delete(assetId);
      this.audioSources.set(assetId, p);
      return p;
    }
    p = this.media.resolve(assetId).then(async (handle) => {
      const source = factory(
        assetId,
        handle,
        this.audioContext ??
          ({
            createBuffer: () => {
              throw new Error("no AudioContext");
            },
          } as unknown as BaseAudioContext),
      );
      const info = await source.open().catch((error: unknown) => {
        source.close();
        throw error;
      });
      if (!info.decodable) {
        source.close();
        throw new Error(`audio of "${assetId}" cannot be decoded`);
      }
      return source;
    });
    const opening = p;
    this.audioSources.set(assetId, opening);
    opening.catch(() => {
      if (this.audioSources.get(assetId) === opening) this.audioSources.delete(assetId);
    });
    while (this.audioSources.size > MAX_OPEN_AUDIO) {
      const [oldest, closing] = this.audioSources.entries().next().value as [string, Promise<AudioSource>];
      this.audioSources.delete(oldest);
      void closing.then((s) => s.close()).catch(() => undefined);
    }
    return opening;
  }
}

export type { PlayerErrorEvent };

const DEFAULT_SHEET_CELL_WIDTH = 320;

function drawLabel(ctx: Ctx2D, text: string, x: number, y: number, w: number, h: number): void {
  const band = Math.max(12, Math.round(h * 0.1));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
  ctx.fillRect(x, y + h - band, w, band);
  ctx.fillStyle = "#ffffff";
  ctx.font = `${Math.round(band * 0.7)}px monospace`;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + Math.round(band / 3), y + h - band / 2);
}

/** The sample rate the composition asks the audio to run at, 48 kHz when it names none. */
function sampleRateOf(composition: Placement | undefined): number {
  return (composition && hasProp(composition, "sampleRate") ? composition.props.sampleRate : undefined) ?? 48000;
}

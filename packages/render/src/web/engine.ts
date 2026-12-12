// The export engine: headless Chrome runs the real Player and draws each frame (footage, titles, three.js, Motion, CSS,
// any React), captures it with drawElementImage and encodes it with WebCodecs. It also mixes and encodes the soundtrack
// and measures the overlays for the layout check. Node serves the page, asks for pieces, and joins what comes back.

import type { MediaResolver } from "@uberscene/player/engine";
import type { AssetManifest } from "@uberscene/sdk";

import type { FontFile } from "../fonts";
import { BROWSER_CODECS, type CodecModes, ensureCodecBinary, usesNative } from "../native/codecs";
import { encoderThreads } from "../native/routes";
import type { NativeEncoded } from "../native/wire";
import { anyChrome, CHROME_MILESTONE, findChrome, otherChromeWarning, wrongChrome } from "./chrome";
import type {
  AudioRequest,
  BoundsOptions,
  InkBounds,
  ListenRequest,
  ListenResult,
  MixRequest,
  MixStretch,
  PageApi,
  SegmentRequest,
  TilesRequest,
} from "./page/protocol";
import { type PageServer, servePage } from "./server";

const PLAYER_WARNING = "[uberscene] ";
/** Bytes read from the page per call: base64 over the DevTools protocol, so kept well under its message limit. */
const READ_CHUNK = 4 * 1024 * 1024;
/** How often a page doing work is asked whether it still answers. */
const PROBE_EVERY_MS = 2000;
/** How long the paint-fallback count may take at shutdown before the browser is closed without it. */
const SHUTDOWN_ASK_MS = 2000;
/** How long closing the browser may take before it is left to die with the process. */
const CLOSE_MS = 5000;
export const FLAGS = [
  // HTML-in-Canvas: the export captures the page's DOM, WebGL and canvases with drawElementImage.
  "--enable-features=CanvasDrawElement",
  // A paint is not held back to the display's refresh rate.
  "--disable-gpu-vsync",
  "--disable-frame-rate-limit",
  "--autoplay-policy=no-user-gesture-required",
  // Without a GPU, WebGL runs on SwiftShader. The page runs only the file being exported, so the opt-in is safe here.
  "--enable-unsafe-swiftshader",
];

export interface BrowserEngineOptions {
  /** The cut file's source text, its props and manifest: the page loads and resolves the file itself. */
  readonly source: string;
  /** The file's own modules, by path from its folder. */
  readonly files?: Readonly<Record<string, string>>;
  readonly props?: Readonly<Record<string, unknown>>;
  readonly manifest: AssetManifest;
  readonly media: MediaResolver;
  /** Every face to set text in: the file's, read in Node, and any passed beside it (`--font`). */
  readonly fonts?: readonly FontFile[];
  /** A Chrome 157 binary; default `UBERSCENE_CHROMIUM`, then Chrome for Testing from the cache (see `findChrome`). */
  readonly executablePath?: string;
  /** Pages that render pieces at the same time; default 1. */
  readonly tabs?: number;
  /** Effects a contact sheet may draw a frame without. */
  readonly disabled?: readonly string[];
  /** Seconds one frame may take before the export fails; default 60. */
  readonly frameTimeout?: number;
  /**
   * The caller handles SIGINT and SIGTERM itself and aborts with `signal`: Chrome is then closed by the export, which
   * removes its partial file first, not by Playwright's own handlers, which exit the process as soon as Chrome is closed.
   */
  readonly ownSignals?: boolean;

  /** Who decodes and encodes: the browser (default) or the native codec process (`UBERSCENE_CODECS`). */
  readonly codecs?: CodecModes;
  /** Messages the page warns with (an asset it cannot read, an engine that is missing). */
  readonly warn?: (message: string) => void;
  /** Progress while Chrome is being downloaded. */
  readonly log?: (message: string) => void;
}

interface Browser {
  version(): string;
  newPage(options: object): Promise<Page>;
  close(): Promise<void>;
}
interface Page {
  goto(url: string): Promise<unknown>;
  on(event: string, listener: (value: never) => void): void;
  waitForFunction(fn: string, arg?: unknown, options?: { timeout: number }): Promise<unknown>;
  evaluate<T>(fn: string): Promise<T>;
  evaluate<T, A>(fn: (arg: A) => T | Promise<T>, arg: A): Promise<T>;
}

export interface Soundtrack {
  readonly bytes: Uint8Array | null;
  readonly codec: string | null;
  readonly warnings: readonly string[];
}

export class BrowserEngine {
  /** Pages not rendering anything now, and callers waiting for one. */
  private readonly idle: Page[];
  private readonly waiting: ((page: Page) => void)[] = [];

  private constructor(
    private readonly browser: Browser,
    private readonly pages: readonly Page[],
    private readonly server: PageServer,
    readonly composition: PageApi["composition"],
    private readonly warn: ((message: string) => void) | undefined,
    /** How long a page may go without answering (its main thread held by the file's code) before it is killed. */
    private readonly stallMs: number,
  ) {
    this.idle = [...pages];
  }

  /** How many pieces render at once. */
  get tabs(): number {
    return this.pages.length;
  }

  static async open(options: BrowserEngineOptions): Promise<BrowserEngine> {
    const chromium = await loadChromium();
    const executablePath = await findChrome({
      executablePath: options.executablePath,
      ...(options.log ? { log: options.log } : {}),
    });
    const codecs = options.codecs ?? BROWSER_CODECS;
    const frameTimeout = (options.frameTimeout ?? 60) * 1000;
    const tabs = Math.max(1, Math.floor(options.tabs ?? 1));
    const native = usesNative(codecs)
      ? { binary: await ensureCodecBinary(options.log), modes: codecs, encodeThreads: encoderThreads(tabs) }
      : undefined;
    const server = await servePage(
      {
        source: options.source,
        ...(options.files ? { files: options.files } : {}),
        props: options.props ?? {},
        manifest: options.manifest,
        startedAt: Date.now(),
        frameTimeout,
        ...(options.disabled?.length ? { disabled: options.disabled } : {}),
        ...(codecs.decode === "native" ? { decoder: "native" as const } : {}),
      },
      options.media,
      options.fonts ?? [],
      native,
    );
    let browser: Browser | null = null;
    try {
      const signals = options.ownSignals ? { handleSIGINT: false, handleSIGTERM: false } : {};
      browser = await chromium
        .launch({ headless: true, args: FLAGS, executablePath, ...signals })
        .catch((error: unknown) => {
          throw new Error(
            `the export could not start Chrome at ${executablePath} (${error instanceof Error ? error.message.split("\n")[0] : String(error)}); set UBERSCENE_CHROMIUM to a Chrome ${CHROME_MILESTONE} binary`,
          );
        });
      const wrong = wrongChrome(browser.version(), executablePath);
      if (wrong && !anyChrome()) throw new Error(wrong);
      if (wrong) options.warn?.(otherChromeWarning(browser.version(), executablePath));
      const pages: Page[] = [];
      for (let i = 0; i < tabs; i++)
        pages.push(await openPage(browser, server.url, i === 0 ? options.warn : undefined));
      const composition = await (pages[0] as Page).evaluate<PageApi["composition"]>("window.__uberscene.composition");
      return new BrowserEngine(browser, pages, server, composition, options.warn, frameTimeout);
    } catch (error) {
      await browser?.close();
      await server.close();
      throw error;
    }
  }

  /** Frames [first, last) encoded into a small container with timestamps from 0, on the next free page. */
  async segment(request: SegmentRequest): Promise<Uint8Array> {
    return this.on(async (page) => {
      const length = await page.evaluate((r: SegmentRequest) => window.__uberscene!.segment(r), request);
      if (typeof length !== "number") throw new Error("the export page encoded natively without being asked to");
      return read(page, length);
    });
  }

  /** Frames [first, last) encoded by the native codec process, on the next free page: its packets, from 0. */
  async segmentNative(request: SegmentRequest): Promise<NativeEncoded> {
    if (!request.native) throw new Error("segmentNative wants the request's native options");
    return this.on(async (page) => {
      const result = await page.evaluate((r: SegmentRequest) => window.__uberscene!.segment(r), request);
      if (typeof result === "number") throw new Error("the export page encoded in the browser instead of natively");
      return this.server.takeEncoded(result.session);
    });
  }

  /** One frame as a PNG or JPEG. */
  async still(t: number, type: "image/png" | "image/jpeg", quality?: number): Promise<Uint8Array> {
    return this.on(async (page) => {
      const length = await page.evaluate(
        ({ t, type, quality }: { t: number; type: "image/png" | "image/jpeg"; quality: number | undefined }) =>
          window.__uberscene!.still(t, type, quality),
        { t, type, quality },
      );
      return read(page, length);
    });
  }

  /** The cells of a contact sheet, each drawn as a PNG tile in one page; with `keepFrames`, each full frame too. */
  async tiles(
    request: TilesRequest,
  ): Promise<{ tiles: Uint8Array[]; frames: Uint8Array[]; bounds: (readonly InkBounds[])[] }> {
    return this.on(async (page) => {
      const count = await page.evaluate((r: TilesRequest) => window.__uberscene!.tiles(r), request);
      const tiles: Uint8Array[] = [];
      const frames: Uint8Array[] = [];
      const bounds: (readonly InkBounds[])[] = [];
      for (let i = 0; i < count; i++) {
        tiles.push(await read(page, await page.evaluate((n: number) => window.__uberscene!.tile(n), i)));
        if (request.zone) bounds.push(await page.evaluate((n: number) => window.__uberscene!.tileBounds(n), i));
        if (request.keepFrames)
          frames.push(await read(page, await page.evaluate((n: number) => window.__uberscene!.frame(n), i)));
      }
      return { tiles, frames, bounds };
    });
  }

  /** A picture of the sound of a stretch, with what was measured of it. */
  async listen(request: ListenRequest): Promise<Omit<ListenResult, "length"> & { bytes: Uint8Array }> {
    return this.on(async (page) => {
      const { length, ...measured } = await page.evaluate((r: ListenRequest) => window.__uberscene!.listen(r), request);
      return { ...measured, bytes: await read(page, length) };
    });
  }

  /** The soundtrack of [from, to), mixed and encoded in the page; null bytes when there is no sound. */
  async audio(request: AudioRequest): Promise<Soundtrack> {
    return this.on(async (page) => {
      const r = await page.evaluate((req: AudioRequest) => window.__uberscene!.audio(req), request);
      return { bytes: r.length > 0 ? await read(page, r.length) : null, codec: r.codec, warnings: r.warnings };
    });
  }

  /**
   * The page's mix of [from, to) for the native encoder: interleaved float stereo clamped to full scale, at the
   * composition's sample rate, handed to `write` a stretch at a time so no whole copy is held. Returns its warnings.
   */
  async mix(request: MixRequest, write: (pcm: Uint8Array) => Promise<void>): Promise<readonly string[]> {
    return this.on(async (page) => {
      await page.evaluate((req: MixRequest) => window.__uberscene!.mixStart(req), request);
      try {
        for (;;) {
          const r: MixStretch = await page.evaluate(() => window.__uberscene!.mixNext(), undefined);
          if (r.warnings) return r.warnings;
          await write(await read(page, r.length));
        }
      } catch (error) {
        await within(
          page.evaluate(() => window.__uberscene!.mixStop(), undefined),
          SHUTDOWN_ASK_MS,
        ).catch(() => undefined);
        throw error;
      }
    });
  }

  /** The ink of each overlay and of the captions at `t`, for the layout check. */
  async bounds(t: number, options?: BoundsOptions): Promise<readonly InkBounds[]> {
    return this.on((page) =>
      page.evaluate((r: { t: number; options?: BoundsOptions }) => window.__uberscene!.bounds(r.t, r.options), {
        t,
        ...(options ? { options } : {}),
      }),
    );
  }

  /** Asset errors the pages' players have reported so far, with the resolver's reason for media it could not serve. */
  async errors(): Promise<readonly string[]> {
    const all = await Promise.all(
      // A page killed for not answering has nothing more to say, and must not hide why it was killed.
      this.pages.map((p) =>
        within(p.evaluate<readonly string[]>("[...window.__uberscene.errors]"), SHUTDOWN_ASK_MS).then(
          (e) => e ?? [],
          () => [],
        ),
      ),
    );
    return [...new Set([...this.server.mediaErrors, ...all.flat()])];
  }

  /** Closes the browser and the server, once: a cancelled export closes it early, and its own `finally` again. */
  close(): Promise<void> {
    this.closing ??= this.shutDown();
    return this.closing;
  }

  private closing: Promise<void> | null = null;

  private async shutDown(): Promise<void> {
    // Said once, here, so every command that drew frames reports it.
    // A page held by the file's code never answers; the count is not worth waiting on it for.
    const counts = await Promise.all(
      this.pages.map((p) =>
        within(p.evaluate<number>("window.__uberscene.paintFallbacks"), SHUTDOWN_ASK_MS).then(
          (n) => n ?? 0,
          () => 0,
        ),
      ),
    );
    const fallbacks = counts.reduce((a, b) => a + b, 0);
    if (fallbacks > 0)
      this.warn?.(
        `${fallbacks} frame${fallbacks === 1 ? " was" : "s were"} captured without the browser confirming the paint, and may show the frame before`,
      );
    await within(this.browser.close(), CLOSE_MS).catch(() => undefined);
    await this.server.close();
  }

  /** Runs `work` on a free page, waiting for one when all are busy. */
  private async on<T>(work: (page: Page) => Promise<T>): Promise<T> {
    const page = this.idle.pop() ?? (await new Promise<Page>((ok) => this.waiting.push(ok)));
    const watch = this.watch(page);
    try {
      return await Promise.race([work(page), watch.stalled]);
    } catch (error) {
      if (error instanceof PageStalled) {
        // The page's own frame timeout runs on the same thread, so it cannot fire: close Chrome from here, or the
        // command waits forever.
        await within(this.browser.close(), CLOSE_MS).catch(() => undefined);
        throw error;
      }
      throw pageError(error, this.server.mediaErrors);
    } finally {
      watch.stop();
      const next = this.waiting.shift();
      if (next) next(page);
      else this.idle.push(page);
    }
  }

  /**
   * Asks `page` every `PROBE_EVERY_MS` for a trivial value. Work in the page that waits (a frame, a fetch) leaves its
   * thread free and the probe is answered; code that never yields holds it, and `stalled` rejects once a probe has
   * gone `stallMs` unanswered.
   */
  private watch(page: Page): { stalled: Promise<never>; stop: () => void } {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let fail: (error: Error) => void = () => undefined;
    const stalled = new Promise<never>((_, reject) => {
      fail = reject;
    });
    stalled.catch(() => undefined);
    const probe = (): void => {
      if (stopped) return;
      timer = setTimeout(() => {
        if (!stopped) fail(new PageStalled(this.stallMs));
      }, this.stallMs);
      // A rejection (the page closed, crashed) is the work's own error to report, not a stall.
      const answered = (): void => {
        if (stopped) return;
        clearTimeout(timer);
        timer = setTimeout(probe, PROBE_EVERY_MS);
      };
      page.evaluate<number>("0").then(answered, answered);
    };
    timer = setTimeout(probe, PROBE_EVERY_MS);
    return {
      stalled,
      stop: () => {
        stopped = true;
        clearTimeout(timer);
      },
    };
  }
}

/** A page whose main thread stopped answering: code in the file that never yields, such as `for (;;) {}`. */
class PageStalled extends Error {
  constructor(ms: number) {
    super(
      `the export page stopped answering for ${ms / 1000} s: the file's code is stuck (an endless loop?) and the export was stopped`,
    );
    this.name = "PageStalled";
  }
}

/** `promise`'s value, or undefined once `ms` have passed; the timer is cleared either way. */
function within<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<undefined>((ok) => {
    timer = setTimeout(() => ok(undefined), ms);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

/**
 * The error to report for work a page failed. A file the resolver could not find reaches the page as a failed fetch
 * of `/media/<id>`: that one is told as the resolver's own message for the asset. Anything else (a frame that timed
 * out, an error in the file's code) is kept as it is, with a media failure seen earlier attached as its cause, so a
 * missing asset under --continue does not stand in for a bug elsewhere.
 */
export function pageError(error: unknown, mediaErrors: readonly string[]): unknown {
  const message = error instanceof Error ? error.message : String(error);
  const fetched = /fetching \/media\/([^\s:]+)/.exec(message)?.[1];
  if (fetched !== undefined) {
    let id = fetched;
    try {
      id = decodeURIComponent(fetched);
    } catch {}
    // Every missing asset is named, the one whose fetch failed first leading: which fetch fails first is a race.
    const said = mediaErrors.find((m) => m.includes(`"${id}"`)) ?? mediaErrors[0];
    if (!said) return error;
    const others = mediaErrors.filter((m) => m !== said);
    return new Error(others.length ? `${said}; also ${others.join("; ")}` : said, { cause: error });
  }
  const [first] = mediaErrors;
  if (first && error instanceof Error && error.cause === undefined) error.cause = new Error(first);
  return error;
}

async function openPage(browser: Browser, url: string, warn: ((m: string) => void) | undefined): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const pageErrors: string[] = [];
  page.on("pageerror", (e: Error) => pageErrors.push(e.message));
  page.on("console", (m: { type(): string; text(): string }) => {
    // The player's own warnings only; the browser's GPU driver messages are not about the file.
    const text = m.text();
    if (m.type() === "warning" && text.startsWith(PLAYER_WARNING)) warn?.(text.slice(PLAYER_WARNING.length));
  });
  await page.goto(url);
  await page
    .waitForFunction("window.__uberscene !== undefined || window.__ubersceneError !== undefined", undefined, {
      timeout: 60_000,
    })
    .catch(() => {
      throw new Error(`the export page did not load${pageErrors.length ? `: ${pageErrors.join("; ")}` : ""}`);
    });
  const failed = await page.evaluate<string | undefined>("window.__ubersceneError");
  if (failed) throw new Error(`the export page could not load the file: ${failed.split("\n")[0]}`);
  return page;
}

function read(page: Page, length: number): Promise<Uint8Array> {
  return readInParts(length, (offset, size) =>
    page.evaluate((r: { offset: number; size: number }) => window.__uberscene!.read(r.offset, r.size), {
      offset,
      size,
    }),
  );
}

/** Bytes a page holds, `length` of them, read through `part`, which gives base64 of [offset, offset + size). */
export async function readInParts(
  length: number,
  part: (offset: number, size: number) => Promise<string>,
): Promise<Uint8Array> {
  const bytes = new Uint8Array(length);
  for (let offset = 0; offset < length; offset += READ_CHUNK)
    bytes.set(Buffer.from(await part(offset, READ_CHUNK), "base64"), offset);
  return bytes;
}

interface Chromium {
  launch(options: object): Promise<Browser>;
}

async function loadChromium(): Promise<Chromium> {
  const playwright = (await import("playwright-core")) as unknown as { chromium: Chromium };
  return playwright.chromium;
}

declare global {
  interface Window {
    __uberscene?: PageApi;
  }
}

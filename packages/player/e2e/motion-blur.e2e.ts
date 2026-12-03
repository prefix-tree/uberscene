// Motion blur in the preview (#226): paused on a fast move, the player shows the blurred frame the export would draw.
// Run with HTML-in-Canvas switched on (Chrome's CanvasDrawElement feature), which the paused blur needs.
import { expect, test } from "@playwright/test";

import config from "../playwright.config";

test.use({
  launchOptions: {
    ...config.use?.launchOptions,
    args: [...(config.use?.launchOptions?.args ?? []), "--enable-features=CanvasDrawElement"],
  },
});

/** How many pixels of the shown picture are neither black nor white: the smear a moving edge leaves. */
const greys = (data: Uint8ClampedArray): number => {
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i]! > 20 && data[i]! < 235) n++;
  return n;
};

test("pausing on a fast move shows it blurred", async ({ page }) => {
  await page.goto("/?comp=motion-blur");
  await page.waitForSelector("body[data-ready='1']");
  const supported = await page.evaluate(
    () => typeof (CanvasRenderingContext2D.prototype as { drawElementImage?: unknown }).drawElementImage === "function",
  );
  test.skip(!supported, "this Chrome has no HTML-in-Canvas");
  await page.evaluate(() => window.__player!.seekTo(0.5));
  await expect.poll(() => page.evaluate(() => window.__player!.core.blurShown), { timeout: 20_000 }).toBe(true);
  const shown = await page.evaluate(() => {
    const surface = document.querySelector("canvas[data-blur-surface]") as HTMLCanvasElement;
    return [...surface.getContext("2d")!.getImageData(0, 0, surface.width, surface.height).data];
  });
  // 15 px of travel across the open shutter, on both edges of a 100 px tall card.
  expect(greys(new Uint8ClampedArray(shown))).toBeGreaterThan(1000);

  // Playing keeps up: the frames it publishes, logged, not asserted.
  const frames = await page.evaluate(async () => {
    const player = window.__player!;
    await player.seekTo(0);
    const times: number[] = [];
    let last = performance.now();
    const off = player.addEventListener("frameupdate", () => {
      const now = performance.now();
      times.push(now - last);
      last = now;
    });
    await player.play();
    await new Promise((r) => setTimeout(r, 800));
    player.pause();
    off();
    return times.sort((a, b) => a - b);
  });
  console.log(
    `playing with motion blur: ${frames.length} frames in 0.8 s, median ${frames[Math.floor(frames.length / 2)]?.toFixed(1)} ms`,
  );
  // Paused again, after the play, the blurred frame comes back.
  await expect.poll(() => page.evaluate(() => window.__player!.core.blurShown), { timeout: 20_000 }).toBe(true);
  expect(await page.evaluate(() => window.__errors)).toEqual([]);
});

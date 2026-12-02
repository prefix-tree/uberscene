// An overlay with a blend is drawn into the canvas, so the preview shows it blended with the footage, as the export
// does. Run with HTML-in-Canvas switched on (Chrome's CanvasDrawElement feature), which the canvas drawing needs.
import { expect, type Page, test } from "@playwright/test";

import config from "../playwright.config";

test.use({
  launchOptions: {
    ...config.use?.launchOptions,
    args: [...(config.use?.launchOptions?.args ?? []), "--enable-features=CanvasDrawElement"],
  },
});

const seek = (page: Page, t: number) => page.evaluate((t) => window.__player!.seekTo(t), t);

/** The pixel at (x, y) of what the viewer sees: the canvases and the DOM above them, composited. */
async function onScreen(page: Page, x: number, y: number): Promise<number[]> {
  const png = (await page.locator("[data-player]").screenshot()).toString("base64");
  return page.evaluate(
    async ({ b64, x, y }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const ctx = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }).getContext(
        "2d",
      )!;
      ctx.drawImage(img, 0, 0);
      return [...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)];
    },
    { b64: png, x, y },
  );
}

test("a multiply title reads the blended colour in the preview", async ({ page }) => {
  await page.goto("/?comp=blend");
  await page.waitForSelector("body[data-ready='1']");
  const supported = await page.evaluate(
    () => typeof (CanvasRenderingContext2D.prototype as { drawElementImage?: unknown }).drawElementImage === "function",
  );
  test.skip(!supported, "this Chrome has no HTML-in-Canvas");
  await seek(page, 0.5);
  // The canvas paints the card: red multiplied with blue is black. Its DOM is kept, for selection, but not shown.
  await expect
    .poll(() =>
      page.evaluate(() => [
        ...(document.querySelector("canvas[data-el='composition']") as HTMLCanvasElement)
          .getContext("2d")!
          .getImageData(320, 180, 1, 1)
          .data.slice(0, 3),
      ]),
    )
    .toEqual([0, 0, 0]);
  expect(await page.locator('[data-el="card"]').count()).toBe(1);
  const [r, g, b] = await onScreen(page, 320, 180);
  expect(r! + g! + b!).toBeLessThan(30);
  // Beside the card, the footage as it is.
  const beside = await onScreen(page, 40, 40);
  expect(beside[2]).toBeGreaterThan(150);
  expect(await page.evaluate(() => window.__errors)).toEqual([]);
});

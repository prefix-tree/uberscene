import { expect, type Page, test } from "@playwright/test";

// The media page: a clip of bars.webm (each frame's number burnt into its top 45 rows in binary, ten cells, the lowest
// bit on the left) from 2 s to 8 s, and tone.ogg under it. e2e/media.setup.ts makes both with ffmpeg.
test.use({ deviceScaleFactor: 2 });

/** The bars' inset in their row and the row's height with footage, as the timeline draws them. */
const INSET = 6;
const ROW = 56;
const ZOOM = 80;

/** The frame number burnt into the filmstrip's picture that starts `x` pixels into the picture row. */
async function frameAt(page: Page, x: number): Promise<number> {
  return page.evaluate(
    ({ x, inset, row }) => {
      const canvas = document.querySelector<HTMLCanvasElement>('[data-editor-bar-media="picture"]');
      if (!canvas) return -1;
      const ctx = canvas.getContext("2d");
      if (!ctx) return -1;
      const dpr = canvas.width / canvas.getBoundingClientRect().width;
      const left = new DOMMatrix(getComputedStyle(canvas).transform).m41;
      const tall = row - 2 * inset;
      const thumb = (tall * 640) / 360;
      // The middle of the binary strip: 22.5 of 360 rows down the picture.
      const y = Math.round((inset + (tall * 22.5) / 360) * dpr);
      let n = 0;
      for (let bit = 0; bit < 10; bit++) {
        const cx = Math.round((x - left + ((bit + 0.5) * thumb) / 10) * dpr);
        const [r = 0, g = 0, b = 0] = ctx.getImageData(cx, y, 1, 1).data;
        if ((r + g + b) / 3 > 128) n |= 1 << bit;
      }
      return n;
    },
    { x, inset: INSET, row: ROW },
  );
}

/** Pixels of a row's canvas that are drawn, across its middle line. */
async function inked(page: Page, track: string): Promise<number> {
  return page.evaluate((track) => {
    const canvas = document.querySelector<HTMLCanvasElement>(`[data-editor-bar-media="${track}"]`);
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return 0;
    const { data } = ctx.getImageData(0, Math.floor(canvas.height / 2), canvas.width, 1);
    let n = 0;
    for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) > 0) n++;
    return n;
  }, track);
}

test("footage bars show a filmstrip of what they play, and sound bars their waveform", async ({ page }) => {
  await page.goto("/media.html");
  await expect(page.locator('[data-editor-bar-media="picture"]')).toBeVisible();

  // The first picture is the clip's first frame: frame 60, 2 s into the file.
  await expect.poll(() => frameAt(page, 0), { timeout: 20_000 }).toBe(60);
  // The strip runs on through the clip: its second picture is later in the file.
  await expect.poll(() => frameAt(page, (ROW - 2 * INSET) * (640 / 360)), { timeout: 20_000 }).toBeGreaterThan(60);

  // The tone draws its waveform across its bar, the clip's own sound under its pictures.
  await expect.poll(() => inked(page, "sound"), { timeout: 20_000 }).toBeGreaterThan(400);

  // Trim a second off the clip's head: its strip now starts at frame 90, 3 s into the file.
  const bar = page.locator('[data-editor-bar="bars"]');
  const box = (await bar.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 2, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 2 + ZOOM / 2, y, { steps: 4 });
  await page.mouse.move(box.x + 2 + ZOOM, y, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.__editor?.executor.state().items.get("bars")?.source?.in)).toBe(3);
  await expect.poll(() => frameAt(page, ZOOM), { timeout: 20_000 }).toBe(90);
});

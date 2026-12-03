import { expect, type Page, test } from "@playwright/test";

// The camera page: a camera at x 80, y -20, zoom 1.5 over a track at depth 1 (the title "deep") and a track with no
// depth (the title "flat"). The far track takes half of the move: its own zoom is 1.25.

const source = (page: Page) => page.evaluate(() => window.__editor!.source());
/** The editor and the sdk agree: the actions the gestures ran, through a fresh executor, write the same file. */
const agrees = async (page: Page) => {
  const [actions, viaSdk] = await page.evaluate(() => {
    const e = window.__editor!;
    return [e.actions.length, e.replay(e.actions)] as const;
  });
  expect(actions).toBeGreaterThan(0);
  expect(await source(page)).toBe(viaSdk);
};
const bar = (page: Page, id: string) => page.locator(`[data-editor-bar="${id}"]`);
const drawn = (page: Page, id: string) => page.locator(`[data-editor-preview] [data-el="${id}"]`);

/** The `box` the file writes on title `id` now, as its x and y. */
const boxOf = async (page: Page, id: string) => {
  const out = await source(page);
  const tag = out.slice(
    out.lastIndexOf("<Title", out.indexOf(`id="${id}"`)),
    out.indexOf(">", out.indexOf(`id="${id}"`)),
  );
  const found = /box=\{\{ x: (-?\d+), y: (-?\d+)/.exec(tag);
  return found ? { x: Number(found[1]), y: Number(found[2]) } : undefined;
};

/** Selects a title two seconds in, and drags it by its move grip. */
async function dragTitle(page: Page, id: string, dx: number, dy: number) {
  await bar(page, id).click();
  const ruler = page.locator("[data-editor-timeline] .cursor-pointer").first();
  const at = (await ruler.boundingBox())!;
  await page.mouse.click(at.x + 2 * 80, at.y + at.height / 2);
  await expect(page.locator("[data-player]")).toHaveAttribute("data-time", "2.0000");
  await expect(page.locator(`[data-editor-handles="${id}"]`)).toBeAttached();
  const grip = (await page.locator('[data-editor-grip="move"]').boundingBox())!;
  const from = { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 10 });
  await page.mouse.up();
}

/** How many screen pixels one composition pixel is in the preview. */
const scaleOf = async (page: Page) =>
  (await page.locator("[data-editor-preview] [data-player]").boundingBox())!.width / 640;

test.beforeEach(async ({ page }) => {
  await page.goto("/camera.html");
  await expect(bar(page, "deep")).toBeVisible();
});

test("dragging a title on a deep track under a moved camera lands it under the pointer", async ({ page }) => {
  const before = (await drawn(page, "deep").boundingBox())!;
  await dragTitle(page, "deep", 90, -45);
  const after = (await drawn(page, "deep").boundingBox())!;
  // It went where the pointer went, to within the whole composition pixel the box is written in.
  expect(Math.abs(after.x - before.x - 90)).toBeLessThan(1.5);
  expect(Math.abs(after.y - before.y + 45)).toBeLessThan(1.5);
  // The box is in the title's own numbers: the drag over the preview's scale and its track's zoom, 1.25. The title
  // had no box, which is one at (0, 0).
  const scale = await scaleOf(page);
  const box = (await boxOf(page, "deep"))!;
  expect(Math.abs(box.x - 90 / scale / 1.25)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.y + 45 / scale / 1.25)).toBeLessThanOrEqual(1);
  await agrees(page);
});

test("the same drag on a track with no depth is written through the camera's whole zoom", async ({ page }) => {
  const before = (await drawn(page, "flat").boundingBox())!;
  await dragTitle(page, "flat", 90, -45);
  const after = (await drawn(page, "flat").boundingBox())!;
  expect(Math.abs(after.x - before.x - 90)).toBeLessThan(1.5);
  expect(Math.abs(after.y - before.y + 45)).toBeLessThan(1.5);
  const scale = await scaleOf(page);
  const box = (await boxOf(page, "flat"))!;
  expect(Math.abs(box.x - (60 + 90 / scale / 1.5))).toBeLessThanOrEqual(1);
  expect(Math.abs(box.y - (80 - 45 / scale / 1.5))).toBeLessThanOrEqual(1);
  // The title on the far track did not move.
  expect(await boxOf(page, "deep")).toBeUndefined();
  await agrees(page);
});

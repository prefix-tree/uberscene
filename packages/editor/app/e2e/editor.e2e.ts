import { readFileSync } from "node:fs";

import { expect, type Page, test } from "@playwright/test";

const original = readFileSync(new URL("../video.tsx", import.meta.url), "utf8");

/** The file as the editor's edits so far leave it. */
const source = (page: Page) => page.evaluate(() => window.__editor!.source());
/** The lines of the file that are not in the original. */
const changed = async (page: Page) => {
  const before = new Set(original.split("\n"));
  return (await source(page)).split("\n").filter((line) => !before.has(line));
};
/**
 * The editor and the sdk agree: the actions the gestures ran, put through a fresh executor with no editor around it,
 * write the same file.
 */
const agrees = async (page: Page) => {
  const [actions, viaSdk] = await page.evaluate(() => {
    const e = window.__editor!;
    return [e.actions.length, e.replay(e.actions)] as const;
  });
  expect(actions).toBeGreaterThan(0);
  expect(await source(page)).toBe(viaSdk);
};

const bar = (page: Page, id: string) => page.locator(`[data-editor-bar="${id}"]`);
/** Presses on a bar at `at` (0 is its left edge, 1 its right) and drags it `dx` pixels. */
async function drag(page: Page, id: string, at: number, dx: number) {
  const box = (await bar(page, id).boundingBox())!;
  const x = box.x + Math.min(Math.max(box.width * at, 2), box.width - 2);
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 8 });
  await page.mouse.up();
}
const field = (page: Page, label: string) => page.locator(`[data-editor-field="${label}"]`);

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(bar(page, "file")).toBeVisible();
});

test("dragging a bar's end trims it, and only its duration changes in the file", async ({ page }) => {
  await drag(page, "file", 1, 40); // 40 px at 80 px a second: half a second, on a frame
  const lines = await changed(page);
  expect(lines).toHaveLength(1);
  expect(lines[0]).toContain('id="file" start={3} duration={3}');
  await agrees(page);
});

test("dragging a bar's start trims it from the left", async ({ page }) => {
  await drag(page, "outro", 0, 16);
  expect(await changed(page)).toEqual([expect.stringContaining('id="outro" start={6.2} duration={2.3}')]);
  await agrees(page);
});

test("dragging a bar moves it", async ({ page }) => {
  await drag(page, "hint", 0.5, 80);
  expect(await changed(page)).toEqual([expect.stringContaining('id="hint" start={2} duration={4}')]);
  await agrees(page);
});

test("a click selects without editing", async ({ page }) => {
  await bar(page, "file").click();
  await expect(bar(page, "file")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-editor-layer="file"]')).toHaveAttribute("aria-pressed", "true");
  expect(await changed(page)).toEqual([]);
});

test("the inspector writes a number, a choice and the text", async ({ page }) => {
  await bar(page, "file").click();
  const size = field(page, "Size").locator("input");
  await size.fill("72");
  await size.press("Enter");
  await field(page, "blend").getByRole("combobox").click();
  await page.getByRole("option", { name: "multiply", exact: true }).click();
  const text = page.getByRole("textbox", { name: "Text" });
  await text.fill("A video is a TSX file");
  await text.blur();
  const out = await source(page);
  expect(out).toContain('blend="multiply"');
  expect(out).toContain("size: 72 }}");
  expect(out).toContain("A video is a TSX file");
  await agrees(page);
});

test("the typography panel writes each property into the title's style, the preset kept", async ({ page }) => {
  await bar(page, "file").click();
  const panel = page.locator("[data-editor-typography]");
  // Every property shows, set in the file or not: the defaults the title has now.
  await expect(field(page, "Line height").locator("input")).toHaveValue(/\d/);
  await panel.getByRole("combobox", { name: "Weight" }).click();
  await page.getByRole("option", { name: /Regular/ }).click();
  await panel.getByRole("radio", { name: "Align left" }).click();
  await panel.getByRole("button", { name: "Italic" }).click();
  await panel.getByRole("radio", { name: "Underline" }).click();
  const spacing = field(page, "Letter spacing").locator("input");
  await spacing.fill("4");
  await spacing.press("Enter");
  const color = panel.getByRole("textbox", { name: "Color", exact: true });
  await color.fill("$primary");
  await color.press("Enter");
  // The title's whole element: a long style is printed over several lines.
  const out = await source(page);
  const line = out.slice(out.indexOf('id="file"'), out.indexOf("</Title>", out.indexOf('id="file"')));
  for (const part of ['preset: "h1"', "size: 96", "weight: 400", 'align: "left"', "italic: true"])
    expect(line).toContain(part);
  for (const part of ['decoration: "underline"', "letterSpacing: 4", 'color: "$primary"']) expect(line).toContain(part);
  await agrees(page);
});

test("a prop written as a name is shown locked", async ({ page }) => {
  await bar(page, "credit").click();
  await expect(field(page, "Size").locator("input")).toBeDisabled();
  await expect(field(page, "Size").getByLabel("Written as code in the file")).toBeVisible();
});

test("delete with the key, then undo: the element is in the file once", async ({ page }) => {
  await bar(page, "file").click();
  await page.keyboard.press("Delete");
  await expect(bar(page, "file")).toHaveCount(0);
  expect(await source(page)).not.toContain('id="file"');
  await page.keyboard.press("ControlOrMeta+z");
  await expect(bar(page, "file")).toBeVisible();
  const out = await source(page);
  expect(out.split('id="file"')).toHaveLength(2);
  expect(out).toBe(original);
});

test("undo and redo through the buttons", async ({ page }) => {
  await drag(page, "file", 1, 40);
  const edited = await source(page);
  await page.getByRole("button", { name: "Undo" }).click();
  expect(await source(page)).toBe(original);
  await page.getByRole("button", { name: "Redo" }).click();
  expect(await source(page)).toBe(edited);
});

test("the arrow keys move the selection by a frame", async ({ page }) => {
  await bar(page, "hint").click();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  expect(await changed(page)).toEqual([expect.stringContaining('id="hint" start={1.1}')]);
  await agrees(page);
});

test("arrow and Delete keys on a focused resize handle or tab are left to it", async ({ page }) => {
  await bar(page, "hint").click();
  // Focused, not clicked: a click elsewhere would clear the selection, and the keys would have nothing to move.
  await page.getByRole("separator").first().focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Delete");
  await expect(bar(page, "hint")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("tab", { name: "Timeline" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Source" })).toHaveAttribute("aria-selected", "true");
  expect(await changed(page)).toEqual([]);
});

test("the Source tab shows the changed line and downloads the file", async ({ page }) => {
  await drag(page, "file", 1, 40);
  await page.getByRole("tab", { name: "Source" }).click();
  const marked = page.locator("[data-editor-source] [data-changed]");
  await expect(marked).toHaveCount(1);
  await expect(marked).toContainText("duration={3}");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("video.tsx");
  const saved = readFileSync((await download.path())!, "utf8");
  expect(saved).toBe(await source(page));
});

// ── keys ────────────────────────────────────────────────────────────────────

const key = (page: Page, path: string, at: number) => page.locator(`[data-editor-key="${path}@${at}"]`);
/** The intro's whole element, as the file now writes it. */
const intro = async (page: Page) => {
  const out = await source(page);
  const start = out.lastIndexOf("<Title", out.indexOf('id="intro"'));
  return out.slice(start, out.indexOf(">", out.indexOf("transform=", start)) + 1);
};
/** Seeks by a press on the ruler, `seconds` from its start. */
async function seekTo(page: Page, seconds: number) {
  const ruler = page.locator("[data-editor-timeline] .cursor-pointer").first();
  const box = (await ruler.boundingBox())!;
  await page.mouse.click(box.x + seconds * 80, box.y + box.height / 2);
}

test("a selected element shows a lane per keyed value, a diamond per key", async ({ page }) => {
  await bar(page, "intro").click();
  await expect(page.locator('[data-editor-lane="transform.opacity"]')).toBeVisible();
  await expect(key(page, "transform.opacity", 0)).toBeVisible();
  await expect(key(page, "transform.opacity", 0.5)).toBeVisible();
  await bar(page, "file").click();
  await expect(page.locator('[data-editor-lane="transform.opacity"]')).toHaveCount(0);
});

test("dragging a key moves it, on a frame", async ({ page }) => {
  await bar(page, "intro").click();
  const box = (await key(page, "transform.opacity", 0.5).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y, { steps: 8 }); // half a second at 80 px a second
  await page.mouse.up();
  expect(await intro(page)).toContain("{ at: 1, value: 1 }");
  await expect(key(page, "transform.opacity", 1)).toHaveAttribute("aria-pressed", "true");
  await agrees(page);
});

test("+ adds a key at the playhead holding the value there", async ({ page }) => {
  await bar(page, "intro").click();
  await seekTo(page, 2);
  await page.locator('[data-editor-add-key="transform.opacity"]').click();
  expect(await intro(page)).toContain("{ at: 2, value: 1 }");
  await agrees(page);
});

test("the inspector re-eases a picked key, and Delete removes it, not the element", async ({ page }) => {
  await bar(page, "intro").click();
  await key(page, "transform.opacity", 0.5).click();
  const panel = page.locator('[data-editor-key-panel="transform.opacity@0.5"]');
  await panel.getByRole("combobox", { name: "easing" }).click();
  await page.getByRole("option", { name: "easeOut", exact: true }).click();
  expect(await intro(page)).toContain('{ at: 0.5, value: 1, easing: "easeOut" }');
  await key(page, "transform.opacity", 0.5).click();
  await page.keyboard.press("Delete");
  await expect(key(page, "transform.opacity", 0.5)).toHaveCount(0);
  await expect(bar(page, "intro")).toBeVisible();
  expect(await intro(page)).not.toContain("at: 0.5");
  await agrees(page);
});

test("a value with no keys gets a lane from the menu", async ({ page }) => {
  await bar(page, "file").click();
  await seekTo(page, 4);
  await page.getByRole("combobox", { name: "Key a value" }).click();
  await page.getByRole("option", { name: "transform.rotation", exact: true }).click();
  await expect(page.locator('[data-editor-lane="transform.rotation"]')).toBeVisible();
  const lines = await changed(page);
  expect(lines.join("\n")).toContain("rotation: [");
  await agrees(page);
});

test("a generator shows as a marked lane, its params edited in the inspector", async ({ page }) => {
  await bar(page, "credit").click();
  await page.locator('[data-editor-generator="transform.rotation"]').click();
  const panel = page.locator('[data-editor-generator-panel="transform.rotation"]');
  const amount = panel.locator('[data-editor-field="amount"] input');
  await amount.fill("3");
  await amount.press("Enter");
  expect(await source(page)).toContain('rotation: { type: "wiggle", amount: 3, frequency: 0.5 }');
  await panel.getByRole("button", { name: "Remove the wiggle" }).click();
  expect(await source(page)).not.toContain("wiggle");
  await agrees(page);
});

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

/** A key on a lane of the mask `mask`, under its element's bar. */
const maskKey = (page: Page, mask: string, path: string, at: number) =>
  page.locator(`[data-editor-lane-element="${mask}"] [data-editor-key="${path}@${at}"]`);
/** The tag's mask, as the file now writes it. */
const reveal = async (page: Page) => {
  const out = await source(page);
  const start = out.indexOf('id="reveal"');
  return out.slice(start, out.indexOf("/>", start));
};

test("a mask's keyed value has a lane under its element, and dragging its key moves it", async ({ page }) => {
  await bar(page, "tag").click();
  const lane = page.locator('[data-editor-lane-element="reveal"][data-editor-lane="opacity"]');
  await expect(lane).toContainText("reveal · opacity");
  await expect(maskKey(page, "reveal", "opacity", 0)).toBeVisible();
  const box = (await maskKey(page, "reveal", "opacity", 1).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y, { steps: 8 }); // half a second at 80 px a second
  await page.mouse.up();
  expect(await reveal(page)).toContain("{ at: 1.5, value: 1 }");
  await expect(maskKey(page, "reveal", "opacity", 1.5)).toHaveAttribute("aria-pressed", "true");
  await agrees(page);
});

test("+ on a mask's lane adds a key on the mask at the playhead, holding its value there", async ({ page }) => {
  await bar(page, "tag").click();
  await seekTo(page, 0.5);
  await page.locator('[data-editor-lane-element="reveal"] [data-editor-add-key="opacity"]').click();
  expect(await reveal(page)).toContain("{ at: 0.5, value: 0.5 }");
  await expect(maskKey(page, "reveal", "opacity", 0.5)).toHaveAttribute("aria-pressed", "true");
  await agrees(page);
});

test("a mask's key re-eases in the inspector, and Delete removes it, not the element", async ({ page }) => {
  await bar(page, "tag").click();
  await maskKey(page, "reveal", "opacity", 1).click();
  const panel = page.locator('[data-editor-key-element="reveal"][data-editor-key-panel="opacity@1"]');
  await panel.getByRole("combobox", { name: "easing" }).click();
  await page.getByRole("option", { name: "easeOut", exact: true }).click();
  expect(await reveal(page)).toContain('{ at: 1, value: 1, easing: "easeOut" }');
  await maskKey(page, "reveal", "opacity", 1).click();
  await page.keyboard.press("Delete");
  await expect(maskKey(page, "reveal", "opacity", 1)).toHaveCount(0);
  await expect(bar(page, "tag")).toBeVisible();
  expect(await reveal(page)).not.toContain("at: 1");
  await agrees(page);
});

// ── handles on the picture ──────────────────────────────────────────────────

const grip = (page: Page, name: string) => page.locator(`[data-editor-grip="${name}"]`);
/** The middle of a grip on the page. */
async function centreOf(page: Page, name: string) {
  const box = (await grip(page, name).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
/** Presses at (x, y), drags by (dx, dy) in steps, lets go; Shift held throughout when `shift`. */
async function pull(page: Page, from: { x: number; y: number }, dx: number, dy: number, shift = false) {
  if (shift) await page.keyboard.down("Shift");
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 10 });
  await page.mouse.up();
  if (shift) await page.keyboard.up("Shift");
}
/** The "file" title's whole element, as the file now writes it. */
const fileTitle = async (page: Page) => {
  const out = await source(page);
  const start = out.lastIndexOf("<Title", out.indexOf('id="file"'));
  return out.slice(start, out.indexOf("</Title>", start));
};
/** Selects the "file" title with the playhead inside it, so its handles show. */
async function pickFile(page: Page, seconds = 4) {
  // A click on a bar puts the playhead at its start, where the title is still coming in: seek after it.
  await bar(page, "file").click();
  await seekTo(page, seconds);
  await expect(page.locator("[data-player]")).toHaveAttribute("data-time", `${seconds.toFixed(4)}`);
  await expect(page.locator('[data-editor-handles="file"]')).toBeAttached();
  await expect(grip(page, "move")).toBeVisible();
}

test("dragging a title on the picture moves it, its box written where it was drawn", async ({ page }) => {
  await pickFile(page);
  const drawn = page.locator('[data-editor-preview] [data-el="file"]');
  const before = (await drawn.boundingBox())!;
  await pull(page, await centreOf(page, "move"), 60, -30);
  expect(await fileTitle(page)).toMatch(/box=\{\{ x: -?\d+, y: -?\d+ \}\}/);
  const after = (await drawn.boundingBox())!;
  // Whole pixels of the composition: within a screen pixel of the drag.
  expect(Math.abs(after.x - before.x - 60)).toBeLessThan(1.5);
  expect(Math.abs(after.y - before.y + 30)).toBeLessThan(1.5);
  await agrees(page);
});

test("dragging a corner scales the title, and Shift one axis only", async ({ page }) => {
  await pickFile(page);
  const corner = await centreOf(page, "scale-2");
  const middle = await centreOf(page, "move");
  // A quarter of the way in to the centre: three quarters of the size.
  await pull(page, corner, (middle.x - corner.x) / 4, (middle.y - corner.y) / 4);
  expect(await fileTitle(page)).toMatch(/transform=\{\{ scale: 0\.7[4-6]\d* \}\}/);
  await agrees(page);
  const edge = await centreOf(page, "scale-2");
  await pull(page, edge, 0, -40, true);
  expect(await fileTitle(page)).toMatch(/transform=\{\{ scale: \{ x: 0\.7[4-6]\d*, y: 0\.\d+ \} \}\}/);
  await agrees(page);
});

test("the grip above the box turns the title, Shift on 15°", async ({ page }) => {
  await pickFile(page);
  const knob = await centreOf(page, "rotate");
  const middle = await centreOf(page, "move");
  // From straight above the centre to straight right of it: a quarter turn clockwise, snapped.
  const reach = middle.y - knob.y;
  await pull(page, knob, reach - 3, reach + 2, true);
  expect(await fileTitle(page)).toContain("transform={{ rotation: 90 }}");
  await agrees(page);
});

test("with auto-key on, a drag writes keys at the playhead", async ({ page }) => {
  await pickFile(page);
  await page.keyboard.press("k");
  await expect(page.locator("[data-editor-autokey]")).toHaveAttribute("aria-pressed", "true");
  await pull(page, await centreOf(page, "move"), 40, 20);
  const title = await fileTitle(page);
  // One second into the title (the playhead at 4 s, the title from 3 s), and the place before it kept at 0.
  expect(title).toMatch(/x: \[\{ at: 0, value: -?\d+ \}, \{ at: 1, value: -?\d+ \}\]/);
  expect(title).toMatch(/y: \[\{ at: 0, value: -?\d+ \}, \{ at: 1, value: -?\d+ \}\]/);
  await expect(page.locator('[data-editor-lane="box.x"]')).toBeVisible();
  await agrees(page);
});

test("a value that has keys is keyed even with auto-key off", async ({ page }) => {
  await pickFile(page);
  await page.locator("[data-editor-autokey]").click();
  await pull(page, await centreOf(page, "move"), 40, 20);
  await page.locator("[data-editor-autokey]").click();
  await expect(page.locator("[data-editor-autokey]")).toHaveAttribute("aria-pressed", "false");
  await seekTo(page, 5);
  await expect(grip(page, "move")).toBeVisible();
  await pull(page, await centreOf(page, "move"), 20, 40);
  const title = await fileTitle(page);
  expect(title).toMatch(/x: \[\{ at: 0, value: -?\d+ \}, \{ at: 1, value: -?\d+ \}, \{ at: 2, value: -?\d+ \}\]/);
  expect(title).toMatch(/y: \[\{ at: 0, value: -?\d+ \}, \{ at: 1, value: -?\d+ \}, \{ at: 2, value: -?\d+ \}\]/);
  await agrees(page);
});

test("a drag on the picture is one edit: undo puts the file back", async ({ page }) => {
  await pickFile(page);
  await pull(page, await centreOf(page, "move"), 50, 25);
  expect(await source(page)).not.toBe(original);
  await page.keyboard.press("ControlOrMeta+z");
  expect(await source(page)).toBe(original);
});

test("a click inside the frame without a drag selects what is under it, and edits nothing", async ({ page }) => {
  await pickFile(page);
  // The hint, on the track above, is drawn over the title's middle: the click picks it, as a click on the picture does.
  await grip(page, "move").click();
  await expect(bar(page, "hint")).toHaveAttribute("aria-pressed", "true");
  expect(await changed(page)).toEqual([]);
});

test("the frame hugs a title's words, not its box as large as the frame", async ({ page }) => {
  await bar(page, "hint").click();
  await seekTo(page, 4);
  await expect(page.locator("[data-player]")).toHaveAttribute("data-time", "4.0000");
  await expect(page.locator('[data-editor-handles="hint"]')).toBeAttached();
  const preview = (await page.locator("[data-editor-preview] [data-player]").boundingBox())!;
  // The words' own box on the page: the text, not the box it is laid out in.
  const words = await page.evaluate(() => {
    const node = document.querySelector('[data-editor-preview] [data-el="hint"]')!;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const first = walker.nextNode()!;
    let last = first;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) last = n;
    range.setStart(first, 0);
    range.setEnd(last, last.textContent!.length);
    const r = range.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  });
  expect(words.w).toBeGreaterThan(0);
  for (let i = 0; i < 4; i++) {
    const c = await centreOf(page, `scale-${i}`);
    expect(c.x).toBeGreaterThanOrEqual(preview.x);
    expect(c.x).toBeLessThanOrEqual(preview.x + preview.width);
    expect(c.y).toBeGreaterThanOrEqual(preview.y);
    expect(c.y).toBeLessThanOrEqual(preview.y + preview.height);
    // Each corner of the frame is near the matching corner of the words' box.
    const near = { x: i === 1 || i === 2 ? words.x + words.w : words.x, y: i >= 2 ? words.y + words.h : words.y };
    expect(Math.abs(c.x - near.x)).toBeLessThan(40);
    expect(Math.abs(c.y - near.y)).toBeLessThan(40);
  }
});

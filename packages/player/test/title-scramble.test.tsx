import { renderToStaticMarkup } from "react-dom/server";

import type { ResolvedState } from "@uberscene/sdk";

import { titleContent } from "../src/elements/title/content";
import { titlePlacement } from "./helpers/title";

const GLYPHS = "#%&@";

/** THE WILD scrambling: the first letter settles 0.25 s in, then one every 0.1 s, glyphs changing every 0.05 s. */
function drawn(time: number, animation: Record<string, unknown> = {}, id = "t", text = "THE WILD"): HTMLElement {
  const placement = {
    ...titlePlacement(
      {
        style: { size: 60 },
        animation: { type: "scramble", in: 0.25, stagger: 0.1, step: 0.05, glyphs: GLYPHS, ...animation },
      },
      text,
    ),
    id,
  };
  const html = renderToStaticMarkup(titleContent({ placement, children: [], state: {} as ResolvedState, time }));
  return new DOMParser().parseFromString(html, "text/html").body.firstElementChild as HTMLElement;
}

/** What shows: each letter's glyph where it has one, else the letter. */
function seen(box: HTMLElement): string {
  let out = "";
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) {
      const parent = n.parentElement as HTMLElement;
      if (parent.style.visibility !== "hidden") out += n.textContent;
      return;
    }
    for (const c of n.childNodes) walk(c);
  };
  walk(box);
  return out;
}

/** The letter boxes: each unsettled letter, drawn hidden for its width, with its glyph over it. */
function boxes(box: HTMLElement): { width: string; glyph: string }[] {
  return [...box.querySelectorAll<HTMLElement>("span")]
    .filter((s) => s.style.display === "inline-block")
    .map((s) => ({ width: s.children[0]!.textContent ?? "", glyph: s.children[1]!.textContent ?? "" }));
}

describe("a scrambling title", () => {
  it("shows a glyph for every letter before the first settles, and keeps its space", () => {
    const shown = seen(drawn(0.1));
    expect(shown).toHaveLength(8);
    expect(shown[3]).toBe(" ");
    for (const ch of shown.replace(" ", "")) expect(GLYPHS).toContain(ch);
  });

  it("settles letter by letter, spaces not counted, from the start of its in", () => {
    // 0.25 + 2 × 0.1: T, H and E have settled; W (the fourth letter, after the space) settles at 0.55.
    const shown = seen(drawn(0.45 + 1e-9));
    expect(shown.slice(0, 4)).toBe("THE ");
    for (const ch of shown.slice(4)) expect(GLYPHS).toContain(ch);
    expect(seen(drawn(0.55)).slice(0, 5)).toBe("THE W");
  });

  it("is the plain text once the last letter has settled, drawn as a title without the animation", () => {
    const settled = drawn(0.25 + 6 * 0.1);
    expect(settled.children).toHaveLength(0);
    expect(settled.textContent).toBe("THE WILD");
    const plain = renderToStaticMarkup(
      titleContent({
        placement: titlePlacement({ style: { size: 60 } }, "THE WILD"),
        children: [],
        state: {} as ResolvedState,
        time: 1,
      }),
    );
    expect(settled.outerHTML).toBe(
      new DOMParser().parseFromString(plain, "text/html").body.firstElementChild!.outerHTML,
    );
  });

  it("draws each unsettled letter in a box sized by its own character, its glyph over it", () => {
    const b = boxes(drawn(0.3));
    // T has settled; H, E, W, I, L, D have not.
    expect(b.map((x) => x.width).join("")).toBe("HEWILD");
    for (const x of b) expect(GLYPHS).toContain(x.glyph);
  });

  it("shows the same glyphs at the same moment, and changes them from step to step", () => {
    expect(seen(drawn(0.12))).toBe(seen(drawn(0.12)));
    const steps = new Set([0, 0.05, 0.1, 0.15, 0.2].map((t) => seen(drawn(t))));
    expect(steps.size).toBeGreaterThan(1);
    // Within one step nothing changes.
    expect(seen(drawn(0.051))).toBe(seen(drawn(0.099)));
  });

  it("scrambles differently with another seed or another id", () => {
    const glyphsOver = (f: (t: number) => HTMLElement) => [0, 0.05, 0.1, 0.15, 0.2].map((t) => seen(f(t))).join("|");
    const base = glyphsOver((t) => drawn(t));
    expect(glyphsOver((t) => drawn(t, { seed: 3 }))).not.toBe(base);
    expect(glyphsOver((t) => drawn(t, {}, "other"))).not.toBe(base);
    expect(glyphsOver((t) => drawn(t, { seed: 3 }))).toBe(glyphsOver((t) => drawn(t, { seed: 3 })));
  });

  it("keeps each word from breaking between its letters' boxes", () => {
    const words = [...drawn(0.1).children].filter((c) => (c as HTMLElement).style.whiteSpace === "nowrap");
    expect(words.map((w) => w.textContent?.length)).toEqual([3 * 2, 4 * 2]);
  });
});

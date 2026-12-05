import { renderToStaticMarkup } from "react-dom/server";

import type { ResolvedState } from "@uberscene/sdk";

import { titleContent } from "../src/elements/title/content";
import { titlePlacement } from "./helpers/title";

/** Widths as a font would give them, in ems: I is narrow, W and @ wide, the rest one em. */
const EM: Record<string, number> = { I: 0.3, W: 1.2, "@": 1.5 };
const fonts: string[] = [];

beforeAll(() => {
  // A canvas that measures by the table above, at the size in the font it is given.
  class FakeCanvas {
    getContext() {
      return {
        font: "",
        measureText(this: { font: string }, text: string) {
          fonts.push(this.font);
          const size = Number(/(\d+)px/.exec(this.font)?.[1] ?? 0);
          const width = [...text].reduce((w, ch) => w + (EM[ch] ?? 1) * size, 0);
          // Ink from the origin to the advance, except @, whose ink reaches 10 px past it on the right.
          return { width, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width + (text === "@" ? 10 : 0) };
        },
      };
    }
  }
  vi.stubGlobal("OffscreenCanvas", FakeCanvas);
});
afterAll(() => vi.unstubAllGlobals());

/** The glyph boxes of IAI scrambling with only `glyph` to show, at 100 px with 10 px letter spacing. */
function glyphBoxes(glyph: string): HTMLElement[] {
  const placement = titlePlacement(
    {
      style: { size: 100, weight: 800, letterSpacing: 10 },
      animation: { type: "scramble", in: 1, stagger: 0.1, glyphs: glyph },
    },
    "IAI",
  );
  const html = renderToStaticMarkup(titleContent({ placement, children: [], state: {} as ResolvedState, time: 0 }));
  const box = new DOMParser().parseFromString(html, "text/html").body.firstElementChild as HTMLElement;
  return [...box.querySelectorAll<HTMLElement>("span")].filter((s) => s.style.position === "absolute");
}

describe("a scramble's glyph wider than its letter", () => {
  it("is squeezed across to the letter's width, centred on it", () => {
    const [i1, a, i2] = glyphBoxes("W");
    // W (1.2 em) over I (0.3 em): a quarter as wide; over A (1 em): 1/1.2.
    expect(i1!.style.transform).toBe("translateX(-50%) translateX(0px) scaleX(0.25)");
    expect(a!.style.transform).toBe(`translateX(-50%) translateX(0px) scaleX(${1 / 1.2})`);
    expect(i2!.style.transform).toBe("translateX(-50%) translateX(0px) scaleX(0.25)");
    // Centred on the letter's ink, not on its box, which ends in the 10 px of letter spacing.
    expect(a!.style.left).toBe("calc(50% - 5px)");
    expect(a!.style.letterSpacing).toBe("0px");
    // Measured in the title's own font and weight.
    expect(fonts.at(-1)).toBe('800 100px "Inter"');
  });

  it("fits its ink, not its advance, and centres the ink", () => {
    const [i1] = glyphBoxes("@");
    // @'s ink is 150 + 10 px; I's place 30 px. Its ink centre sits 5 px right of its box's centre.
    const s = 30 / 160;
    expect(i1!.style.transform).toBe(`translateX(-50%) translateX(${-5 * s}px) scaleX(${s})`);
  });

  it("is left as it is when it is narrower", () => {
    const [i1, a] = glyphBoxes("I");
    expect(i1!.style.transform).toBe("translateX(-50%)");
    expect(a!.style.transform).toBe("translateX(-50%)");
  });
});

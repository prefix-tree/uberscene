// Steps that land on a frame start must fire on that frame: computed as doubles, a sum of 0.1 s steps is a hair past
// the frame it falls on (0.1 * 3 is 0.30000000000000004), and the step showed a frame late.
import { frameStartSeconds } from "@uberscene/kit/schema";

import { wordShown } from "../src/elements/title/content";
import { freezeSmil } from "../src/overlays/smil";
import { parseSvg, serialize } from "../src/overlays/svg";
import { FakeFrameSource } from "./helpers/fakes";
import { childrenOf, makeState } from "./helpers/state";
import { ClipDecoder } from "./internal";

const rate = { num: 30, den: 1 };
const frame9 = frameStartSeconds(9, rate);

describe("frame-exact timing", () => {
  it("shows the 4th word, 0.1 s apart, on frame 9", () => {
    expect(wordShown(3, 0.1, frameStartSeconds(8, rate), 5)).toBe(false);
    expect(wordShown(3, 0.1, frame9, 5)).toBe(true);
  });

  it("starts the 4th repeat of a 0.1 s SVG loop on frame 9", () => {
    const blink = (t: number) =>
      serialize(
        freezeSmil(
          parseSvg(
            '<svg width="10" height="10"><rect width="10" height="10" opacity="1"><animate attributeName="opacity" values="1;0" calcMode="discrete" dur="0.1s" repeatCount="indefinite"/></rect></svg>',
          ).root!,
          t,
          [],
        ),
      );
    expect(blink(frameStartSeconds(8, rate))).toContain('opacity="0"');
    expect(blink(frame9)).toContain('opacity="1"');
  });

  it("ends a freeze from 0.1 s lasting 0.2 s before frame 9", async () => {
    const state = makeState({
      tracks: [
        {
          id: "main",
          items: [
            {
              id: "c",
              kind: "clip",
              source: { in: 0, out: 4, asset: "a" },
              children: [{ id: "fr", kind: "freeze", props: { at: 2, start: 0.1, duration: 0.2 } }],
            },
          ],
        },
      ],
    });
    const p = state.items.get("c")!;
    const d = new ClipDecoder(new FakeFrameSource("a"), p, childrenOf(state, "c"), () => 1);
    const start = p.range.start.toSeconds();
    expect((await d.frameFor(start + frameStartSeconds(8, rate), true))!.timestamp).toBeCloseTo(2);
    expect((await d.frameFor(start + frame9, true))!.timestamp).not.toBeCloseTo(2);
    d.dispose();
  });
});

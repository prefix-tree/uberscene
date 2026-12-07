// The page's decoder of a clip's sound counts a range's samples in ticks: `to - from` on doubles can land a hair past a
// sample (0.4000000000000001 - 0.3 is 0.10000000000000009 s) and count one sample more than the range holds.
import { describe, expect, it } from "vitest";

import { MediabunnyPcm } from "../src/pcm";

describe("MediabunnyPcm", () => {
  it("gives a missing asset's range as silence of exactly its samples, whatever float noise its ends carry", async () => {
    const missing: string[] = [];
    const pcm = new MediabunnyPcm({ resolve: () => Promise.reject(new Error("gone")) }, (asset) => missing.push(asset));
    try {
      const end = 0.1 + 0.2 + 0.1; // 0.4000000000000001
      const silence = await pcm.range("a", 0.3, end);
      expect(silence.sampleRate).toBe(48000);
      expect(silence.channels[0]?.length).toBe(4800);
      expect((await pcm.range("a", 0, 1)).channels[0]?.length).toBe(48000);
      expect(missing).toEqual(["a"]);
    } finally {
      pcm.dispose();
    }
  });
});

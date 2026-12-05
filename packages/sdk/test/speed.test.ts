import { describe, expect, it } from "vitest";

import { frameStartSeconds } from "@uberscene/kit/schema";

import { freezeShift } from "../src/resolve/speed";

describe("freezeShift", () => {
  const rate = { num: 30, den: 1 };

  it("ends a hold from 0.1 s lasting 0.2 s before frame 9, not a frame after", () => {
    const holds = [{ start: 0.1, duration: 0.2, at: 5 }];
    expect(freezeShift(holds, frameStartSeconds(8, rate))).toEqual({ held: 5 });
    expect(freezeShift(holds, frameStartSeconds(9, rate))).toEqual({ rel: 0.1 });
  });
});

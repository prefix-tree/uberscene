// The delay an MP3's LAME header gives, and where that header is. What it is for is held to real files by the render
// package's `audio-timing` browser test.
import { id3Length, mp3Delay } from "../src/media/audio-timing";

/** An MPEG-1 stereo frame with an Info header that has every field, then an encoder's name and its delay. */
function frame(encoder: string, delay: number, word = "Info"): Uint8Array {
  const bytes = new Uint8Array(417);
  bytes.set([0xff, 0xfb, 0x90, 0x00]);
  const put = (at: number, text: string) =>
    bytes.set(
      [...text].map((c) => c.charCodeAt(0)),
      at,
    );
  put(36, word);
  bytes[43] = 0x0f;
  const lame = 36 + 8 + 4 + 4 + 100 + 4;
  put(lame, encoder);
  bytes[lame + 21] = delay >> 4;
  bytes[lame + 22] = (delay & 15) << 4;
  return bytes;
}

describe("mp3Delay", () => {
  it("is the encoder's delay and the decoder's", () => {
    expect(mp3Delay(frame("LAME3.100", 576))).toBe(1105);
    expect(mp3Delay(frame("Lavc60.31", 1105, "Xing"))).toBe(1634);
  });

  it("finds the frame after padding", () => {
    expect(mp3Delay(new Uint8Array([0, 0, 0, ...frame("LAME3.100", 576)]))).toBe(1105);
  });

  it("is 0 where no header says", () => {
    expect(mp3Delay(frame("", 576))).toBe(0);
    expect(mp3Delay(frame("LAME3.100", 576, "none"))).toBe(0);
    expect(mp3Delay(new Uint8Array(50))).toBe(0);
    expect(mp3Delay(frame("LAME3.100", 576).subarray(0, 60))).toBe(0);
  });
});

describe("id3Length", () => {
  it("counts the tag, its header and its footer", () => {
    const tag = (flags: number) => new Uint8Array([0x49, 0x44, 0x33, 4, 0, flags, 0, 0, 2, 1]);
    expect(id3Length(tag(0))).toBe(10 + 257);
    expect(id3Length(tag(0x10))).toBe(20 + 257);
    expect(id3Length(frame("LAME3.100", 576))).toBe(0);
  });
});

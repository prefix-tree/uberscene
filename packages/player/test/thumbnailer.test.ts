import { createThumbnailer, gridTicks, type PicturePicker, type Thumbnail, type ThumbnailBackend } from "../src/media";

/** A backend that "decodes" a picture per time and records what it was asked for. */
function fakeBackend() {
  const asked: number[][] = [];
  let opened = 0;
  const backend: ThumbnailBackend = {
    async pictures(_handle, kind): Promise<PicturePicker> {
      opened++;
      return {
        async *at(times) {
          asked.push([...times]);
          for (const t of times) {
            await Promise.resolve();
            yield t > 100
              ? null
              : ({ image: { t, kind } as unknown as CanvasImageSource, width: 85, height: 48 } as Thumbnail);
          }
        },
        close: () => undefined,
      };
    },
    waveform: async () => ({ binSeconds: 0.01, peaks: [0.5], rms: [0.3] }),
  };
  return { backend, asked, opened: () => opened };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

describe("thumbnailer", () => {
  it("snaps times to a power-of-two grid that coarser zooms share", () => {
    const t = createThumbnailer({}, {}, fakeBackend().backend);
    // A picture every 0.9 s: the grid is 1 s.
    expect(t.snap(2.4, 0.9)).toBe(2);
    expect(t.snap(2.6, 0.9)).toBe(3);
    // Every 3 s: the grid is 4 s, whose points are also on the 1 s grid.
    expect(t.snap(5.9, 3)).toBe(4);
    // A step of 0 keeps the time: a clip's first frame.
    expect(t.snap(0.1, 0)).toBeCloseTo(0.1, 12);
    expect(gridTicks(1 / 30, 0)).toBe(gridTicks(1 / 30, 0));
    // A small slip stays on the same grid point, so it reuses the picture.
    expect(t.snap(2.02, 0.9)).toBe(t.snap(1.97, 0.9));
  });

  it("decodes what is wanted once, in time order, and keeps it", async () => {
    const fake = fakeBackend();
    const t = createThumbnailer({ a: "a.webm" }, {}, fake.backend);
    let landed = 0;
    t.subscribe(() => landed++);
    t.want(
      "row",
      [3, 1, 2].map((time) => ({ asset: "a", kind: "video" as const, time })),
    );
    await settle();
    await settle();
    expect(fake.asked).toEqual([[1, 2, 3]]);
    expect(landed).toBe(3);
    expect(t.get("a", 2)?.width).toBe(85);
    // Scrolled back: nothing is decoded again.
    t.want(
      "row",
      [1, 2].map((time) => ({ asset: "a", kind: "video" as const, time })),
    );
    await settle();
    expect(fake.asked).toHaveLength(1);
    expect(t.stats()).toEqual({ decoded: 3, kept: 3 });
    expect(fake.opened()).toBe(1);
  });

  it("drops what scrolled out of view before it is decoded", async () => {
    const fake = fakeBackend();
    const t = createThumbnailer({ a: "a.webm" }, {}, fake.backend);
    t.want(
      "row",
      Array.from({ length: 20 }, (_, i) => ({ asset: "a", kind: "video" as const, time: i })),
    );
    // Before the first batch is done, the view moves on to 50..52.
    t.want(
      "row",
      [50, 51, 52].map((time) => ({ asset: "a", kind: "video" as const, time })),
    );
    for (let i = 0; i < 10; i++) await settle();
    expect(fake.asked.flat()).not.toContain(10);
    expect(t.get("a", 51)).toBeDefined();
    expect(t.get("a", 10)).toBeUndefined();
  });

  it("keeps a bounded number of pictures per asset, the least recently drawn going first", async () => {
    const fake = fakeBackend();
    const t = createThumbnailer({ a: "a.webm" }, { perAsset: 4 }, fake.backend);
    t.want(
      "row",
      [0, 1, 2, 3].map((time) => ({ asset: "a", kind: "video" as const, time })),
    );
    for (let i = 0; i < 5; i++) await settle();
    t.get("a", 0);
    t.want(
      "row",
      [4, 5].map((time) => ({ asset: "a", kind: "video" as const, time })),
    );
    for (let i = 0; i < 5; i++) await settle();
    expect(t.stats().kept).toBe(4);
    expect(t.get("a", 0)).toBeDefined();
    expect(t.get("a", 1)).toBeUndefined();
    expect(t.get("a", 5)).toBeDefined();
  });

  it("an image is one picture whatever the time, and a time past the end is not asked twice", async () => {
    const fake = fakeBackend();
    const t = createThumbnailer({ i: "i.png", a: "a.webm" }, {}, fake.backend);
    t.want("row", [
      { asset: "i", kind: "image", time: 0 },
      { asset: "i", kind: "image", time: 7 },
      { asset: "a", kind: "video", time: 200 },
    ]);
    for (let i = 0; i < 5; i++) await settle();
    expect(t.get("i", 3)).toBeDefined();
    expect(t.get("a", 200)).toBeUndefined();
    const before = fake.asked.length;
    t.want("row", [{ asset: "a", kind: "video", time: 200 }]);
    await settle();
    expect(fake.asked.length).toBe(before);
  });

  it("decodes a waveform once per asset", async () => {
    const fake = fakeBackend();
    const spy = vi.spyOn(fake.backend, "waveform");
    const t = createThumbnailer({ a: "a.ogg" }, {}, fake.backend);
    const [x, y] = await Promise.all([t.waveform("a"), t.waveform("a")]);
    expect(x).toEqual({ binSeconds: 0.01, peaks: [0.5], rms: [0.3] });
    expect(y).toBe(x);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await t.waveform("missing")).toBeNull();
  });
});

// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

import { useAssetUrl } from "@uberscene/kit";
import { installAssetResolver, layerFramesPending } from "@uberscene/kit/schema";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let answer = (_url: string | null): void => {};
const asked: string[] = [];
const resolve = (ref: string) => {
  asked.push(ref);
  return new Promise<string | null>((done) => {
    answer = done;
  });
};
beforeAll(() => installAssetResolver(() => resolve));
afterAll(() => installAssetResolver(null));

describe("useAssetUrl", () => {
  let host: HTMLElement;
  let root: Root;
  beforeEach(() => {
    asked.length = 0;
    host = document.createElement("div");
    root = createRoot(host);
  });
  afterEach(() => act(() => root.unmount()));

  function Picture() {
    const url = useAssetUrl("asset:portrait");
    return url ? <img src={url} alt="" /> : null;
  }

  it("gives the asset's URL once it is read, and holds the frame until then", async () => {
    const before = layerFramesPending();
    act(() => root.render(<Picture />));
    expect(asked).toEqual(["asset:portrait"]);
    expect(host.querySelector("img")).toBeNull();
    expect(layerFramesPending()).toBe(before + 1);
    await act(async () => answer("blob:portrait"));
    expect(host.querySelector("img")?.getAttribute("src")).toBe("blob:portrait");
    expect(layerFramesPending()).toBe(before);
  });

  it("lets the frame go when it unmounts before the asset is read", () => {
    const before = layerFramesPending();
    act(() => root.render(<Picture />));
    expect(layerFramesPending()).toBe(before + 1);
    act(() => root.render(null));
    expect(layerFramesPending()).toBe(before);
  });

  it("says a Player is needed when none has installed a resolver", () => {
    installAssetResolver(null);
    const errors: unknown[] = [];
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      act(() => root.render(<Picture />));
    } catch (error) {
      errors.push(error);
    }
    quiet.mockRestore();
    installAssetResolver(() => resolve);
    expect(String(errors[0])).toContain("needs a Player");
  });
});

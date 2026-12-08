// A carousel in the player: at each slide's still moment only that slide's elements are drawn, with the tracks beside
// the slides, and free code on a slide reads which slide it is on.
import { Composition, Layer, Slide, Slides, Title, Track, useSlide } from "@uberscene/kit";
import { collectModule, resolve, slideStillTime } from "@uberscene/sdk";

import { mountPlayer } from "./helpers/react";

/** The page's number of the count, as free code writes it. */
function PageNumber() {
  const slide = useSlide();
  return <span>{slide ? `${slide.id} ${slide.number}/${slide.count}` : "no slide"}</span>;
}

function Video() {
  return (
    <Composition fps={30} width={640} height={360}>
      <Track id="chrome" layout="free">
        <Title id="brand" start={0} duration="fill">
          Brand
        </Title>
        <Layer id="outside" start={0} duration="fill">
          <PageNumber />
        </Layer>
      </Track>
      <Slides duration={1}>
        <Slide id="one">
          <Track id="one-words" layout="free">
            <Title id="one-title">One</Title>
            <Layer id="one-number">
              <PageNumber />
            </Layer>
          </Track>
        </Slide>
        <Slide id="two" duration={2}>
          <Track id="two-words" layout="free">
            <Title id="two-title" start={0.5}>
              Two
            </Title>
            <Layer id="two-number">
              <PageNumber />
            </Layer>
          </Track>
        </Slide>
        <Slide id="three">
          <Track id="three-words" layout="free">
            <Title id="three-title">Three</Title>
            <Layer id="three-number">
              <PageNumber />
            </Layer>
          </Track>
        </Slide>
      </Slides>
    </Composition>
  );
}

describe("slides in the player", () => {
  const state = resolve(collectModule({ default: Video } as never), { assets: {} });

  it("draws only a slide's elements at its still moment, with what is beside the slides", async () => {
    expect(state.errors).toEqual([]);
    const m = await mountPlayer(state, <Video />);
    const drawn = () =>
      [...m.container.querySelectorAll<HTMLElement>("[data-el]")]
        .map((el) => el.dataset.el)
        .filter((id) => id !== "composition")
        .sort();
    const stills = (state.slides ?? []).map((slide) => slideStillTime(slide, state.composition.rate));
    expect(stills).toEqual([0.5, 2, 3.5]);
    const seen: (string | undefined)[][] = [];
    for (const at of stills) {
      await m.seek(at);
      seen.push(drawn());
    }
    expect(seen).toEqual([
      ["brand", "one-number", "one-title", "outside"],
      ["brand", "outside", "two-number", "two-title"],
      ["brand", "outside", "three-number", "three-title"],
    ]);
    await m.unmount();
  });

  it("tells free code which slide it is on, and that a layer beside the slides is on none", async () => {
    const m = await mountPlayer(state, <Video />);
    const text = (id: string) => m.container.querySelector(`[data-el="${id}"][data-kind="layer"]`)?.textContent;
    await m.seek(0.5);
    expect(text("one-number")).toBe("one 1/3");
    expect(text("outside")).toBe("no slide");
    await m.seek(2);
    expect(text("two-number")).toBe("two 2/3");
    await m.seek(3.5);
    expect(text("three-number")).toBe("three 3/3");
    await m.unmount();
  });
});

// A carousel's slides: each `<Slide>` is a stretch of the video, and what it holds is timed to it. The resolver turns
// a slide's tracks into ordinary tracks and placements with the video's times, so these tests read the timeline as
// any tool does.
import { describe, expect, it } from "vitest";

import { frameAtSeconds, parseRate } from "@uberscene/kit/schema";
import {
  buildSourceIndex,
  collectModule,
  Executor,
  foldToSource,
  lint,
  loadModule,
  type ResolvedState,
  resolve,
  slideOfTrack,
  slideStillTime,
  timelineRows,
} from "@uberscene/sdk";

import { resolveFresh } from "../src/resolve/cache";
import { manifest, propsOf } from "./helpers";

const file = (
  body: string,
  fps = "30",
) => `import { Camera, Clip, Composition, Shape, Slide, Slides, Title, Track } from "@uberscene/kit";

export default function Video() {
  return (
    <Composition fps={${fps}} width={1080} height={1350}>
${body}
    </Composition>
  );
}
`;

const tree = (text: string) => collectModule(loadModule(text) as never, {}, { index: buildSourceIndex(text) });
const load = (text: string): ResolvedState => resolve(tree(text), manifest);

/** An element's start and end, in seconds. */
const span = (state: ResolvedState, id: string): [number, number] | undefined => {
  const p = state.items.get(id);
  return p ? [p.range.start.toSeconds(), p.range.end.toSeconds()] : undefined;
};
const messages = (state: ResolvedState): string[] => state.errors.map((e) => `${e.id}: ${e.message}`);

const CAROUSEL = file(`      <Track id="chrome" layout="free">
        <Title id="brand" start={0} duration="fill">Every slide</Title>
      </Track>
      <Slides duration={1}>
        <Slide id="one">
          <Track id="one-words" layout="free">
            <Title id="one-title">One</Title>
          </Track>
        </Slide>
        <Slide id="two" duration={2}>
          <Track id="two-pictures" layout="free">
            <Clip id="two-clip" src="asset:interview" in={2} />
          </Track>
          <Track id="two-words" layout="free">
            <Title id="two-title" start={0.5}>Two</Title>
            <Title id="two-short" start={0.25} duration={0.5}>Short</Title>
          </Track>
        </Slide>
        <Slide id="three">
          <Track id="three-row">
            <Clip id="three-a" src="asset:interview" duration={0.25} />
            <Title id="three-b">Rest</Title>
          </Track>
        </Slide>
      </Slides>
      <Track id="over" layout="free">
        <Title id="mark" start={0} duration={1.5}>Over</Title>
      </Track>`);

describe("slides", () => {
  const state = load(CAROUSEL);

  it("resolve and lint clean", () => {
    expect(state.errors).toEqual([]);
    expect(lint(CAROUSEL, { manifest })).toEqual([]);
  });

  it("each start where the one before ends, as long as its own duration or the slides'", () => {
    expect(state.slides?.map((s) => [s.id, s.number, s.range.start.toSeconds(), s.range.end.toSeconds()])).toEqual([
      ["one", 1, 0, 1],
      ["two", 2, 1, 3],
      ["three", 3, 3, 4],
    ]);
    expect(state.composition.duration).toBe(4);
  });

  it("are placed over the time they show, and their tracks are ordinary tracks that say their slide", () => {
    expect(span(state, "slides")).toEqual([0, 4]);
    expect(span(state, "two")).toEqual([1, 3]);
    expect(state.items.get("two")).toMatchObject({ kind: "slide", parent: "slides", track: null });
    expect(state.items.get("two-words")).toMatchObject({ kind: "track", parent: "two" });
    expect(state.tracks.map((t) => [t.id, t.order, t.slide])).toEqual([
      ["chrome", 0, undefined],
      ["one-words", 1, "one"],
      ["two-pictures", 2, "two"],
      ["two-words", 3, "two"],
      ["three-row", 4, "three"],
      ["over", 5, undefined],
    ]);
  });

  it("time an element with no start and no duration to its slide", () => {
    expect(span(state, "one-title")).toEqual([0, 1]);
    // A clip shows its source from `in`, cut at the slide's end.
    expect(span(state, "two-clip")).toEqual([1, 3]);
    expect(state.items.get("two-clip")?.source).toMatchObject({ in: 2, out: 4 });
  });

  it("read a written start as seconds into the slide", () => {
    expect(span(state, "two-title")).toEqual([1.5, 3]);
    expect(span(state, "two-short")).toEqual([1.25, 1.75]);
    // The file's props are as written: the start is the slide's, not the video's.
    expect(propsOf(state.items.get("two-title"))?.start).toBe(0.5);
  });

  it("start a sequence track at its slide's start, the last element lasting to the slide's end", () => {
    expect(span(state, "three-a")).toEqual([3, 3.25]);
    expect(span(state, "three-b")).toEqual([3.25, 4]);
  });

  it("leave the tracks beside them ordinary tracks over the whole video", () => {
    expect(span(state, "brand")).toEqual([0, 4]);
    expect(span(state, "mark")).toEqual([0, 1.5]);
  });

  it("say which slide a track is in, with its number and the count", () => {
    expect(slideOfTrack(state, "two-words")).toEqual({ id: "two", number: 2, count: 3 });
    expect(slideOfTrack(state, "chrome")).toBeUndefined();
  });

  it("are in the rows: each slide, and the slide of each track", () => {
    const rows = timelineRows(state);
    expect(rows.slides).toEqual([
      {
        id: "one",
        number: 1,
        start: 0,
        end: 1,
        duration: 1,
        startFrame: 0,
        endFrame: 30,
        still: 0.5,
        tracks: ["one-words"],
      },
      {
        id: "two",
        number: 2,
        start: 1,
        end: 3,
        duration: 2,
        startFrame: 30,
        endFrame: 90,
        still: 2,
        tracks: ["two-pictures", "two-words"],
      },
      {
        id: "three",
        number: 3,
        start: 3,
        end: 4,
        duration: 1,
        startFrame: 90,
        endFrame: 120,
        still: 3.5,
        tracks: ["three-row"],
      },
    ]);
    expect(rows.tracks.find((t) => t.id === "two-words")).toMatchObject({ slide: "two" });
    expect(rows.tracks.find((t) => t.id === "chrome")).not.toHaveProperty("slide");
    expect(timelineRows(load(file(`      <Track id="t" layout="free" />`)))).not.toHaveProperty("slides");
  });

  it("have no slides in a file that writes none", () => {
    expect(load(file(`      <Track id="t" layout="free" />`)).slides).toBeUndefined();
  });

  it("make the video as long as the slides, whatever they hold", () => {
    const empty = load(
      file(`      <Slides duration={2}>
        <Slide id="a" />
        <Slide id="b" />
      </Slides>`),
    );
    expect(empty.errors).toEqual([]);
    expect(empty.composition.duration).toBe(4);
  });
});

describe("slides at 29.97 fps", () => {
  // Three slides, the second with its own length: lengths are added as ticks, so each starts on the tick the last ends on.
  const text = file(
    `      <Slides duration={1}>
        <Slide id="a"><Track id="a-t" layout="free"><Title id="a-title">A</Title></Track></Slide>
        <Slide id="b" duration={0.7}><Track id="b-t" layout="free"><Title id="b-title">B</Title></Track></Slide>
        <Slide id="c"><Track id="c-t" layout="free"><Title id="c-title">C</Title></Track></Slide>
      </Slides>`,
    '"29.97"',
  );
  const state = load(text);
  const rate = parseRate("29.97");

  it("places each slide on exact ticks", () => {
    expect(state.errors).toEqual([]);
    const slides = state.slides ?? [];
    expect(slides.map((s) => s.range.start.ticks)).toEqual([0, 254_016_000_000, 254_016_000_000 * 1.7]);
    for (let i = 1; i < slides.length; i++) expect(slides[i]?.range.start.equals(slides[i - 1]!.range.end)).toBe(true);
    for (const slide of slides) {
      const title = state.items.get(`${slide.id}-title`);
      expect(title?.range.equals(slide.range)).toBe(true);
    }
  });

  it("takes each slide's still at the start of a frame inside the slide, in its middle", () => {
    for (const slide of state.slides ?? []) {
      const at = slideStillTime(slide, rate);
      const frame = frameAtSeconds(at, rate);
      // The start of that frame, to the tick.
      expect(Math.round(at * 254_016_000_000)).toBe((frame * 254_016_000_000 * 1001) / 30000);
      expect(at).toBeGreaterThanOrEqual(slide.range.start.toSeconds());
      expect(at).toBeLessThan(slide.range.end.toSeconds());
    }
    // Slide a holds frames 0 to 29, so its middle frame is 15; slide c holds frames 51 to 80, so 66.
    expect((state.slides ?? []).map((s) => frameAtSeconds(slideStillTime(s, rate), rate))).toEqual([15, 40, 66]);
  });

  it("takes a 30 fps slide's still half way through it", () => {
    const slides = load(CAROUSEL).slides ?? [];
    expect(slides.map((s) => slideStillTime(s, parseRate(30)))).toEqual([0.5, 2, 3.5]);
  });
});

describe("an element that does not fit its slide", () => {
  it("is an error that names the element, the slide and the fix", () => {
    const state = load(
      file(`      <Slides duration={1}>
        <Slide id="one">
          <Track id="words" layout="free">
            <Title id="long" start={0.5} duration={1}>Too long</Title>
          </Track>
        </Slide>
        <Slide id="two" />
      </Slides>`),
    );
    expect(state.errors).toEqual([
      {
        code: "INVALID_TIME_RANGE",
        id: "long",
        prop: "duration",
        message:
          '"long" ends 0.5 s after <Slide id="one"> does (the slide is 1 s long): shorten it, or give the slide a longer duration',
      },
    ]);
  });

  it("is reported on a sequence track too, and for an element that fills the video", () => {
    const state = load(
      file(`      <Slides duration={1}>
        <Slide id="one">
          <Track id="row">
            <Clip id="a" src="asset:interview" duration={0.75} />
            <Clip id="b" src="asset:interview" duration={0.75} />
          </Track>
          <Track id="free" layout="free">
            <Title id="filler" duration="fill">Whole video</Title>
          </Track>
        </Slide>
        <Slide id="two" />
      </Slides>`),
    );
    expect(state.errors.map((e) => [e.code, e.id])).toEqual([
      ["INVALID_TIME_RANGE", "b"],
      ["INVALID_TIME_RANGE", "filler"],
    ]);
  });

  it("is not reported for one that ends exactly with its slide", () => {
    const state = load(
      file(`      <Slides duration={0.3}>
        <Slide id="one">
          <Track id="words" layout="free">
            <Title id="fits" start={0.1} duration={0.2}>Fits</Title>
          </Track>
        </Slide>
      </Slides>`),
    );
    expect(state.errors).toEqual([]);
  });
});

describe("anchors and slides", () => {
  it("keep working, to an element of another slide too", () => {
    const state = load(
      file(`      <Slides duration={2}>
        <Slide id="one">
          <Track id="one-t" layout="free">
            <Title id="first" start={0.5} duration={1}>First</Title>
            <Title id="after-first" anchor="first.end">After</Title>
          </Track>
        </Slide>
        <Slide id="two">
          <Track id="two-t" layout="free">
            <Title id="second" start={1} duration={0.5}>Second</Title>
          </Track>
        </Slide>
        <Slide id="three">
          <Track id="three-t" layout="free">
            <Title id="echo" anchor="second" offset={0.25} duration={0.5}>Echo</Title>
          </Track>
        </Slide>
      </Slides>`),
    );
    expect(state.errors).toEqual([]);
    // Anchored in its own slide with no length: from the anchor to the slide's end.
    expect(span(state, "after-first")).toEqual([1.5, 2]);
    // Anchored to an element of the slide before: it shows there.
    expect(span(state, "second")).toEqual([3, 3.5]);
    expect(span(state, "echo")).toEqual([3.25, 3.75]);
  });
});

describe("the shape of slides", () => {
  it("a <Slide> outside <Slides> names its fix", () => {
    const state = load(
      file(`      <Slide id="lost">
        <Track id="t" layout="free" />
      </Slide>`),
    );
    expect(messages(state)).toEqual([
      "lost: <Slide> belongs inside <Slides>: wrap the slides of <Composition> in one <Slides>",
    ]);
  });

  it("a second <Slides> names its fix", () => {
    const state = load(
      file(`      <Slides id="first">
        <Slide id="a" />
      </Slides>
      <Slides id="second">
        <Slide id="b" />
      </Slides>`),
    );
    expect(messages(state)).toEqual([
      'second: a composition has one <Slides>: move these slides into <Slides id="first">',
    ]);
  });

  it("<Slides> inside a camera names its fix", () => {
    const state = load(
      file(`      <Camera id="cam">
        <Slides>
          <Slide id="a" />
        </Slides>
      </Camera>`),
    );
    expect(messages(state)).toEqual([
      "slides: <Slides> cannot go inside a <Camera>: write it straight in <Composition>, beside the camera",
    ]);
  });

  it("anything but tracks inside a slide names its fix", () => {
    const state = load(
      file(`      <Slides>
        <Slide id="a">
          <Title id="loose">Loose</Title>
        </Slide>
      </Slides>`),
    );
    expect(messages(state)).toEqual(['loose: <Slide> holds <Track>s only: put <title> in a <Track> of <Slide id="a">']);
  });

  it("anything but slides inside <Slides> names its fix", () => {
    const state = load(
      file(`      <Slides>
        <Track id="stray" layout="free" />
        <Slide id="a" />
      </Slides>`),
    );
    expect(messages(state)).toEqual([
      'stray: <Slides> holds <Slide>s only: put <Track id="stray"> in a <Slide>, or outside <Slides> to show on every slide',
    ]);
  });

  it("a <Slides> written with no id is named slides, and one with an id by it", () => {
    expect(load(CAROUSEL).items.get("slides")?.kind).toBe("slides");
    const named = load(
      file(`      <Slides id="pages">
        <Slide id="a" />
      </Slides>`),
    );
    expect(named.errors).toEqual([]);
    expect(named.items.get("pages")?.kind).toBe("slides");
  });
});

// ── editing ─────────────────────────────────────────────────────────────────

/** The tree each editor was made from, for a fresh resolve of it with the editor's log. */
const TREES = new WeakMap<Executor, ReturnType<typeof tree>>();

const editor = (text: string): Executor => {
  const source = tree(text);
  const exec = new Executor({ tree: source, manifest });
  TREES.set(exec, source);
  return exec;
};

const saved = (text: string, exec: Executor): string => {
  const result = foldToSource(text, exec.log(), exec.state());
  expect(result.skipped).toEqual([]);
  return result.text;
};

const run = (exec: Executor, action: Parameters<Executor["execute"]>[0]): void => {
  const result = exec.execute(action);
  expect(result.ok ? [] : result.errors).toEqual([]);
};

/** The slides in order, each with when it shows. */
const slidesOf = (state: ResolvedState) =>
  (state.slides ?? []).map((s) => `${s.number} ${s.id} ${s.range.start.toSeconds()}-${s.range.end.toSeconds()}`);

/** Everything a resolve answers about a carousel, as plain data. */
const answer = (state: ResolvedState) => ({
  composition: state.composition,
  tracks: state.tracks,
  slides: state.slides,
  items: [...state.items.entries()],
  errors: state.errors,
});

/** The cached resolve of the editor's state is the one worked out from nothing. */
function expectFresh(_text: string, exec: Executor, step: string): void {
  const source = TREES.get(exec);
  if (!source) throw new Error("an editor these tests did not make");
  expect(answer(exec.state()), step).toEqual(answer(resolveFresh(source, manifest, exec.log())));
}

describe("the slide actions", () => {
  it("slide/add puts an empty slide at a position, and the slides after it move", () => {
    const exec = editor(CAROUSEL);
    const before = answer(exec.state());
    run(exec, { type: "slide/add", params: { slideId: "new", position: 1, duration: 0.5 } });
    expect(slidesOf(exec.state())).toEqual(["1 one 0-1", "2 new 1-1.5", "3 two 1.5-3.5", "4 three 3.5-4.5"]);
    // What the later slides hold moved with them.
    expect(span(exec.state(), "two-title")).toEqual([2, 3.5]);
    expect(span(exec.state(), "three-b")).toEqual([3.75, 4.5]);
    expectFresh(CAROUSEL, exec, "after slide/add");
    const text = saved(CAROUSEL, exec);
    expect(text).toContain(`<Slide id="new" duration={0.5}`);
    expect(slidesOf(load(text))).toEqual(slidesOf(exec.state()));
    expect(load(text).errors).toEqual([]);
    expect(exec.undo()?.ok).toBe(true);
    expect(answer(exec.state())).toEqual(before);
    expect(exec.redo()?.ok).toBe(true);
    expect(slidesOf(exec.state())).toEqual(["1 one 0-1", "2 new 1-1.5", "3 two 1.5-3.5", "4 three 3.5-4.5"]);
  });

  it("slide/add makes the <Slides> for a composition's first slide, and its undo takes both away", () => {
    const bare = file(`      <Track id="chrome" layout="free">
        <Title id="brand" start={0} duration={1}>Brand</Title>
      </Track>`);
    const exec = editor(bare);
    const before = answer(exec.state());
    run(exec, { type: "slide/add", params: { slideId: "first" } });
    run(exec, { type: "track/add", params: { trackId: "first-words", slide: "first", layout: "free" } });
    expect(slidesOf(exec.state())).toEqual(["1 first 0-1"]);
    expect(exec.state().tracks.map((t) => [t.id, t.slide])).toEqual([
      ["chrome", undefined],
      ["first-words", "first"],
    ]);
    const text = saved(bare, exec);
    expect(text).toContain(`<Slides id="slides">`);
    expect(load(text).errors).toEqual([]);
    expect(load(text).tracks.map((t) => [t.id, t.slide])).toEqual(exec.state().tracks.map((t) => [t.id, t.slide]));
    expect(exec.undo()?.ok).toBe(true);
    expect(exec.undo()?.ok).toBe(true);
    expect(answer(exec.state())).toEqual(before);
  });

  it("slide/remove takes a slide away with what it holds, and its undo puts all of it back", () => {
    const exec = editor(CAROUSEL);
    const before = answer(exec.state());
    run(exec, { type: "slide/remove", params: { slideId: "two" } });
    expect(slidesOf(exec.state())).toEqual(["1 one 0-1", "2 three 1-2"]);
    expect(exec.state().items.has("two-clip")).toBe(false);
    expect(span(exec.state(), "three-b")).toEqual([1.25, 2]);
    expectFresh(CAROUSEL, exec, "after slide/remove");
    const text = saved(CAROUSEL, exec);
    expect(text).not.toContain("two-clip");
    expect(slidesOf(load(text))).toEqual(slidesOf(exec.state()));
    expect(exec.undo()?.ok).toBe(true);
    expect(answer(exec.state())).toEqual(before);
    expect(exec.redo()?.ok).toBe(true);
    expect(slidesOf(exec.state())).toEqual(["1 one 0-1", "2 three 1-2"]);
  });

  it("slide/remove of the last slide takes the <Slides> with it, and its undo brings it back as it was", () => {
    const one = file(`      <Slides duration={2}>
        <Slide id="only">
          <Track id="words" layout="free">
            <Title id="word">Word</Title>
          </Track>
        </Slide>
      </Slides>`);
    const exec = editor(one);
    const before = answer(exec.state());
    run(exec, { type: "slide/remove", params: { slideId: "only" } });
    expect(exec.state().slides).toBeUndefined();
    expect(saved(one, exec)).not.toContain("<Slides");
    expect(exec.undo()?.ok).toBe(true);
    expect(answer(exec.state())).toEqual(before);
    expect(span(exec.state(), "word")).toEqual([0, 2]);
  });

  it("slide/reorder moves a slide to a position with everything on it", () => {
    const exec = editor(CAROUSEL);
    const before = answer(exec.state());
    run(exec, { type: "slide/reorder", params: { slideId: "three", position: 0 } });
    expect(slidesOf(exec.state())).toEqual(["1 three 0-1", "2 one 1-2", "3 two 2-4"]);
    expect(span(exec.state(), "three-b")).toEqual([0.25, 1]);
    expect(span(exec.state(), "one-title")).toEqual([1, 2]);
    expect(span(exec.state(), "two-title")).toEqual([2.5, 4]);
    // Tracks draw in the file's order, so they are numbered in the new order.
    expect(exec.state().tracks.map((t) => t.id)).toEqual([
      "chrome",
      "three-row",
      "one-words",
      "two-pictures",
      "two-words",
      "over",
    ]);
    expectFresh(CAROUSEL, exec, "after slide/reorder");
    const text = saved(CAROUSEL, exec);
    expect(slidesOf(load(text))).toEqual(slidesOf(exec.state()));
    expect(load(text).errors).toEqual([]);
    expect(exec.undo()?.ok).toBe(true);
    expect(answer(exec.state())).toEqual(before);
    expect(exec.redo()?.ok).toBe(true);
    expect(slidesOf(exec.state())).toEqual(["1 three 0-1", "2 one 1-2", "3 two 2-4"]);
  });

  it("refuses a slide that is not there, and an id that is taken", () => {
    const exec = editor(CAROUSEL);
    expect(exec.can({ type: "slide/remove", params: { slideId: "nope" } })).toMatchObject({
      ok: false,
      errors: [{ code: "ELEMENT_NOT_FOUND" }],
    });
    expect(exec.can({ type: "slide/reorder", params: { slideId: "one-words", position: 0 } }).ok).toBe(false);
    expect(exec.can({ type: "slide/add", params: { slideId: "two" } })).toMatchObject({
      ok: false,
      errors: [{ code: "DUPLICATE_ID" }],
    });
  });
});

describe("a cached resolve of slides is the one worked out from nothing", () => {
  it("after an edit that changes a slide's duration: the later slides' elements move", () => {
    const exec = editor(CAROUSEL);
    expectFresh(CAROUSEL, exec, "at first");
    run(exec, { type: "source/setProps", params: { id: "one", props: { duration: 1.5 } } });
    expect(slidesOf(exec.state())).toEqual(["1 one 0-1.5", "2 two 1.5-3.5", "3 three 3.5-4.5"]);
    expect(span(exec.state(), "one-title")).toEqual([0, 1.5]);
    expect(span(exec.state(), "two-clip")).toEqual([1.5, 3.5]);
    expect(span(exec.state(), "three-a")).toEqual([3.5, 3.75]);
    expectFresh(CAROUSEL, exec, "after one slide grew");
    // The length every slide without its own takes.
    run(exec, { type: "source/setProps", params: { id: "slides", props: { duration: 2 } } });
    expect(slidesOf(exec.state())).toEqual(["1 one 0-1.5", "2 two 1.5-3.5", "3 three 3.5-5.5"]);
    expect(span(exec.state(), "three-b")).toEqual([3.75, 5.5]);
    expectFresh(CAROUSEL, exec, "after the slides' duration changed");
    // An edit inside one slide, with the others taken as they were.
    run(exec, { type: "source/setProps", params: { id: "two-short", props: { start: 1 } } });
    expect(span(exec.state(), "two-short")).toEqual([2.5, 3]);
    expectFresh(CAROUSEL, exec, "after an element moved inside its slide");
    expect(exec.undo()?.ok).toBe(true);
    expect(exec.undo()?.ok).toBe(true);
    expect(exec.undo()?.ok).toBe(true);
    expectFresh(CAROUSEL, exec, "after the undos");
    expect(answer(exec.state())).toEqual(answer(load(CAROUSEL)));
  });

  it("after a reorder, and after the reorder is undone", () => {
    const exec = editor(CAROUSEL);
    expectFresh(CAROUSEL, exec, "at first");
    run(exec, { type: "slide/reorder", params: { slideId: "two", position: 0 } });
    expectFresh(CAROUSEL, exec, "after the reorder");
    run(exec, { type: "slide/reorder", params: { slideId: "one", position: 2 } });
    expectFresh(CAROUSEL, exec, "after a second reorder");
    expect(exec.undo()?.ok).toBe(true);
    expectFresh(CAROUSEL, exec, "after one undo");
    expect(exec.undo()?.ok).toBe(true);
    expect(answer(exec.state())).toEqual(answer(load(CAROUSEL)));
  });

  it("with an element anchored into another slide, when that slide moves", () => {
    const text = file(`      <Slides duration={1}>
        <Slide id="a">
          <Track id="a-t" layout="free">
            <Title id="lead" start={0.25} duration={0.5}>Lead</Title>
          </Track>
        </Slide>
        <Slide id="b">
          <Track id="b-t" layout="free">
            <Title id="tail" anchor="lead" offset={0.125} duration={0.25}>Tail</Title>
            <Title id="plain">Plain</Title>
          </Track>
        </Slide>
      </Slides>`);
    const exec = editor(text);
    expectFresh(text, exec, "at first");
    expect(span(exec.state(), "tail")).toEqual([0.375, 0.625]);
    run(exec, { type: "slide/add", params: { slideId: "front", position: 0, duration: 2 } });
    expect(span(exec.state(), "tail")).toEqual([2.375, 2.625]);
    expectFresh(text, exec, "after a slide was added in front");
    run(exec, { type: "source/setProps", params: { id: "lead", props: { start: 0.5 } } });
    expect(span(exec.state(), "tail")).toEqual([2.625, 2.875]);
    expectFresh(text, exec, "after the anchor moved");
  });
});

describe("track actions on a slide's tracks", () => {
  it("track/add with a slide puts the track in it, over its tracks or at a position among them", () => {
    const exec = editor(CAROUSEL);
    run(exec, { type: "track/add", params: { trackId: "two-top", slide: "two", layout: "free" } });
    run(exec, { type: "track/add", params: { trackId: "two-under", slide: "two", position: 0 } });
    expect(
      exec
        .state()
        .tracks.filter((t) => t.slide === "two")
        .map((t) => t.id),
    ).toEqual(["two-under", "two-pictures", "two-words", "two-top"]);
    const text = saved(CAROUSEL, exec);
    expect(load(text).tracks.map((t) => [t.id, t.slide])).toEqual(exec.state().tracks.map((t) => [t.id, t.slide]));
    expect(exec.can({ type: "track/add", params: { trackId: "x", slide: "nope" } }).ok).toBe(false);
  });

  it("track/add with no slide still counts the composition's own tracks, the slides as one row", () => {
    const exec = editor(CAROUSEL);
    run(exec, { type: "track/add", params: { trackId: "top", layout: "free" } });
    expect(exec.state().tracks.map((t) => t.id)).toEqual([
      "chrome",
      "one-words",
      "two-pictures",
      "two-words",
      "three-row",
      "over",
      "top",
    ]);
    expect(exec.state().tracks.find((t) => t.id === "top")?.slide).toBeUndefined();
  });

  it("track/remove takes a slide's track away, and its undo puts it back in its slide where it stood", () => {
    const exec = editor(CAROUSEL);
    const before = answer(exec.state());
    run(exec, { type: "track/remove", params: { trackId: "two-pictures" } });
    expect(exec.state().items.has("two-clip")).toBe(false);
    expect(exec.undo()?.ok).toBe(true);
    expect(answer(exec.state())).toEqual(before);
  });

  it("track/reorder moves a slide's track among the tracks of its slide", () => {
    const exec = editor(CAROUSEL);
    const before = answer(exec.state());
    run(exec, { type: "track/reorder", params: { trackId: "two-words", position: 0 } });
    expect(
      exec
        .state()
        .tracks.filter((t) => t.slide === "two")
        .map((t) => t.id),
    ).toEqual(["two-words", "two-pictures"]);
    expect(load(saved(CAROUSEL, exec)).tracks.map((t) => t.id)).toEqual(exec.state().tracks.map((t) => t.id));
    expect(exec.undo()?.ok).toBe(true);
    expect(answer(exec.state())).toEqual(before);
  });

  it("track/reorder of a track beside the slides counts the slides as one row", () => {
    const exec = editor(CAROUSEL);
    const before = answer(exec.state());
    // chrome, the slides, over: position 2 is above the slides.
    run(exec, { type: "track/reorder", params: { trackId: "chrome", position: 2 } });
    expect(exec.state().tracks.map((t) => t.id)).toEqual([
      "one-words",
      "two-pictures",
      "two-words",
      "three-row",
      "over",
      "chrome",
    ]);
    expect(exec.state().errors).toEqual([]);
    expect(exec.undo()?.ok).toBe(true);
    expect(answer(exec.state())).toEqual(before);
  });

  it("track/duplicate copies a slide's track into the same slide", () => {
    const exec = editor(CAROUSEL);
    const before = answer(exec.state());
    run(exec, { type: "track/duplicate", params: { sourceTrackId: "two-words", trackId: "two-copy", idMap: {} } });
    expect(
      exec
        .state()
        .tracks.filter((t) => t.slide === "two")
        .map((t) => t.id),
    ).toEqual(["two-pictures", "two-words", "two-copy"]);
    expect(span(exec.state(), "two-title_two-copy")).toEqual([1.5, 3]);
    expect(exec.state().errors).toEqual([]);
    expect(exec.undo()?.ok).toBe(true);
    expect(answer(exec.state())).toEqual(before);
  });

  it("track/setLayout keeps a slide's elements where they played, their starts counted from the slide", () => {
    const exec = editor(CAROUSEL);
    const before = answer(exec.state());
    run(exec, { type: "track/setLayout", params: { trackId: "three-row", layout: "free" } });
    expect(exec.state().errors).toEqual([]);
    expect(span(exec.state(), "three-a")).toEqual([3, 3.25]);
    expect(span(exec.state(), "three-b")).toEqual([3.25, 4]);
    expect(propsOf(exec.state().items.get("three-b"))?.start).toBe(0.25);
    expect(exec.undo()?.ok).toBe(true);
    expect(answer(exec.state())).toEqual(before);
  });
});

describe("timing actions on a slide's elements", () => {
  // An action takes times of the video, and the file writes a start as seconds into the slide.
  const text = file(`      <Slides duration={2}>
        <Slide id="one">
          <Track id="one-t" layout="free">
            <Title id="a">A</Title>
          </Track>
        </Slide>
        <Slide id="two">
          <Track id="two-t" layout="free">
            <Clip id="c" src="asset:interview" in={2} />
            <Title id="b" start={0.5} duration={1}>B</Title>
            <Title id="d" start={1.5} duration={0.25}>D</Title>
          </Track>
          <Track id="two-s">
            <Clip id="s1" src="asset:interview" duration={0.5} />
            <Clip id="s2" src="asset:interview" duration={0.5} />
          </Track>
        </Slide>
      </Slides>`);

  type Input = Parameters<Executor["execute"]>[0];
  const cases: readonly [
    name: string,
    action: Input,
    spans: Record<string, [number, number]>,
    written?: [string, number],
  ][] = [
    [
      "clip/move to a time of the video",
      { type: "clip/move", params: { id: "b", place: { start: 3 } } },
      { b: [3, 4] },
      ["b", 1],
    ],
    [
      "clip/split",
      { type: "clip/split", params: { id: "b", at: 3, newId: "b2" } },
      { b: [2.5, 3], b2: [3, 3.5] },
      ["b2", 1],
    ],
    [
      "clip/split of a clip that fills its slide",
      { type: "clip/split", params: { id: "c", at: 3, newId: "c2" } },
      { c: [2, 3], c2: [3, 4] },
      ["c2", 1],
    ],
    [
      "clip/split on a sequence track",
      { type: "clip/split", params: { id: "s1", at: 2.25, newId: "s1b" } },
      { s1: [2, 2.25], s1b: [2.25, 2.5], s2: [2.5, 3] },
    ],
    [
      "clip/trim of the in edge",
      { type: "clip/trim", params: { id: "b", edge: "in", value: 2.75 } },
      { b: [2.75, 3.5] },
      ["b", 0.75],
    ],
    [
      "clip/trim of the out edge",
      { type: "clip/trim", params: { id: "b", edge: "out", value: 3.25 } },
      { b: [2.5, 3.25] },
    ],
    [
      "clip/trimToPlayhead",
      { type: "clip/trimToPlayhead", params: { id: "b", at: 2.75, edge: "in" } },
      { b: [2.75, 3.5] },
      ["b", 0.75],
    ],
    [
      "clip/rippleDelete on a free track",
      { type: "clip/rippleDelete", params: { id: "b" } },
      { d: [2.5, 2.75] },
      ["d", 0.5],
    ],
    [
      "clip/add at a time of the video",
      {
        type: "clip/add",
        params: { id: "n", trackId: "two-t", src: "asset:interview", place: { start: 2.5 }, duration: 0.5 },
      },
      { n: [2.5, 3] },
      ["n", 0.5],
    ],
    [
      "clip/add on a sequence track",
      {
        type: "clip/add",
        params: { id: "n", trackId: "two-s", src: "asset:interview", place: { after: "s2" }, duration: 0.5 },
      },
      { n: [3, 3.5] },
    ],
    [
      "clip/move to the first slide's track",
      { type: "clip/move", params: { id: "d", trackId: "one-t", place: { start: 0.25 } } },
      { d: [0.25, 0.5] },
      ["d", 0.25],
    ],
  ];

  for (const [name, action, spans, written] of cases)
    it(`${name}: lands where it says, undoes, and is written back`, () => {
      const exec = editor(text);
      const before = answer(exec.state());
      run(exec, action);
      const state = exec.state();
      expect(state.errors).toEqual([]);
      for (const [id, want] of Object.entries(spans)) expect(span(state, id), id).toEqual(want);
      if (written) expect(propsOf(state.items.get(written[0]))?.start).toBe(written[1]);
      expectFresh(text, exec, name);
      const again = load(saved(text, exec));
      expect(again.errors).toEqual([]);
      for (const [id, want] of Object.entries(spans)) expect(span(again, id), `${id} in the file`).toEqual(want);
      expect(exec.undo()?.ok).toBe(true);
      expect(answer(exec.state())).toEqual(before);
    });

  it("refuses an edit that would run an element past its slide, and leaves the file as it was", () => {
    const exec = editor(text);
    const before = answer(exec.state());
    const result = exec.execute({ type: "clip/move", params: { id: "b", place: { start: 3.5 } } });
    expect(result.ok).toBe(false);
    expect(result.errors?.[0]?.code).toBe("BREAKS_FILE");
    expect(result.errors?.[0]?.message).toContain('<Slide id="two">');
    expect(answer(exec.state())).toEqual(before);
  });
});

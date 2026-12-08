// The two kinds a carousel is written with: what their schemas take, and what the kind table says of them.
import { capabilitiesOf, defaultIdOf, SCHEMAS_BY_KIND } from "@uberscene/kit/schema";

describe("<Slides>", () => {
  const schema = SCHEMAS_BY_KIND.slides;

  it("is named slides and gives each slide a second, unless it says", () => {
    expect(schema.parse({})).toEqual({ id: "slides", duration: 1 });
    expect(schema.parse({ id: "pages", duration: 2.5 })).toEqual({ id: "pages", duration: 2.5 });
    expect(defaultIdOf("slides")).toBe("slides");
    expect(defaultIdOf("slide")).toBeUndefined();
  });

  it("refuses a duration that is not a positive number, and props it does not have", () => {
    expect(schema.safeParse({ duration: 0 }).success).toBe(false);
    expect(schema.safeParse({ duration: -1 }).success).toBe(false);
    expect(schema.safeParse({ duration: "fill" }).success).toBe(false);
    expect(schema.safeParse({ start: 1 }).success).toBe(false);
  });

  it("holds slides only, in a composition, and draws nothing itself", () => {
    expect(capabilitiesOf("slides").childKinds).toEqual(["slide"]);
    expect(capabilitiesOf("composition").childKinds).toContain("slides");
    expect(capabilitiesOf("camera").childKinds).not.toContain("slides");
    expect(capabilitiesOf("slides")).toMatchObject({ plane: "none", spansVideo: true });
  });
});

describe("<Slide>", () => {
  const schema = SCHEMAS_BY_KIND.slide;

  it("needs an id, and takes a duration of its own", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.parse({ id: "intro" })).toEqual({ id: "intro" });
    expect(schema.parse({ id: "intro", duration: 3 })).toEqual({ id: "intro", duration: 3 });
  });

  it("refuses a duration that is not a positive number, and a start: a slide starts where the one before ends", () => {
    expect(schema.safeParse({ id: "a", duration: 0 }).success).toBe(false);
    expect(schema.safeParse({ id: "a", start: 2 }).success).toBe(false);
  });

  it("holds tracks only", () => {
    expect(capabilitiesOf("slide").childKinds).toEqual(["track"]);
    expect(capabilitiesOf("slide")).toMatchObject({ plane: "none" });
  });
});

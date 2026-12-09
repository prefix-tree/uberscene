import { describe, expect, it } from "vitest";

import { KIT_ELEMENTS } from "../src/schema";

// A `<Nested>`'s scene is a component: one that returns tracks, or another file's default export, a whole
// composition. `props` is what it is called with.

const schema = KIT_ELEMENTS.nested.schema;
const Scene = () => null;

describe("the nested schema", () => {
  it("takes a component as `of`", () => {
    expect(schema.safeParse({ id: "n", of: Scene }).success).toBe(true);
  });

  it("takes `props`, a plain object of anything, a function among it", () => {
    const parsed = schema.safeParse({ id: "n", of: Scene, props: { music: false, onBeat: () => 1, list: [1, 2] } });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.props).toMatchObject({ music: false, list: [1, 2] });
    expect(schema.safeParse({ id: "n", of: Scene }).data?.props).toBeUndefined();
  });

  it("refuses `props` that are not an object", () => {
    for (const props of ["music", 3, [1], null])
      expect(schema.safeParse({ id: "n", of: Scene, props }).success, String(props)).toBe(false);
  });

  it('refuses of="file:…" and names the fix', () => {
    const parsed = schema.safeParse({ id: "n", of: "file:../clip-band.tsx" });
    expect(parsed.error?.issues.map((i) => [i.path.join("."), i.message])).toEqual([
      ["of", `of="file:../clip-band.tsx" is not read: import the file's default export and write of={Name}`],
    ]);
  });

  it("says what `of` takes when it is anything else", () => {
    for (const of of [undefined, 3, "Scene"]) {
      const parsed = schema.safeParse({ id: "n", ...(of === undefined ? {} : { of }) });
      expect(parsed.error?.issues[0]?.message).toBe(
        "of takes a component: write of={Scene}, or import another file's default export and write of={Name}",
      );
    }
  });

  it("still refuses a prop it does not know: what a scene needs goes in `props`", () => {
    expect(schema.safeParse({ id: "n", of: Scene, music: false }).success).toBe(false);
  });
});

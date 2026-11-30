// The `loop-direction` rule: a loop written with the `mode` it took before `direction`, wherever the loop stands.
import { describe, expect, it } from "vitest";

import { buildSourceIndex, collectModule, fixSource, lint, loadModule, resolve } from "@uberscene/sdk";

import { manifest } from "./helpers";

const file = (props: string) => `import { Composition, Shape, Track } from "@uberscene/kit";

export default function Video() {
  return (
    <Composition fps={30} width={1000} height={600}>
      <Track id="cards" layout="free">
        <Shape id="card" start={0} duration={4} type="rectangle" width={100} height={100} ${props} />
      </Track>
    </Composition>
  );
}
`;

const keys = "keys: [{ at: 0, value: 0 }, { at: 1, value: 30 }]";
const OLD = file(
  `transform={{ rotation: { type: "loop", mode: "pingpong", ${keys} } }} effects={[{ type: "blur", radius: { type: "loop", ${keys}, mode: "repeat" } }]}`,
);

const errorsOf = (text: string) =>
  resolve(collectModule(loadModule(text) as never, {}, { index: buildSourceIndex(text) }), manifest).errors;

const loops = (text: string) => lint(text, { rules: ["loop-direction"] });

describe("a loop written with mode", () => {
  it("is reported at each path it stands at, naming direction", () => {
    const found = loops(OLD);
    expect(found.map((d) => [d.severity, d.id, d.prop])).toEqual([
      ["error", "card", "transform.rotation"],
      ["error", "card", "effects.0.radius"],
    ]);
    expect(found[0]?.message).toBe('a loop\'s `mode` is now `direction`; write direction: "alternate"');
    expect(found[1]?.message).toBe(
      'a loop\'s `mode` is now `direction`; "repeat" is the default direction, "normal": leave it out',
    );
    expect(found.every((d) => d.fix && d.fix.length > 0)).toBe(true);
    // The file as it was does not resolve: the resolver says the same.
    expect(errorsOf(OLD).map((e) => e.prop)).toEqual(["transform.rotation", "effects.0.radius"]);
  });

  it("is fixed: pingpong becomes alternate, repeat goes, and the file resolves clean", () => {
    const fixed = fixSource(OLD, { rules: ["loop-direction"] });
    expect(fixed.remaining).toEqual([]);
    expect(fixed.text).toBe(
      file(
        `transform={{ rotation: { type: "loop", direction: "alternate", ${keys} } }} effects={[{ type: "blur", radius: { type: "loop", ${keys} } }]}`,
      ),
    );
    expect(errorsOf(fixed.text)).toEqual([]);
  });

  it("is fixed in an object written one key to a line, and keeps single quotes", () => {
    const text = file(`transform={{
            scale: {
              type: "loop",
              mode: "repeat",
              ${keys},
            },
            opacity: { type: 'loop', mode: 'pingpong', ${keys} },
          }}`);
    const fixed = fixSource(text, { rules: ["loop-direction"] });
    expect(fixed.text).toBe(
      file(`transform={{
            scale: {
              type: "loop",
              ${keys},
            },
            opacity: { type: 'loop', direction: 'alternate', ${keys} },
          }}`),
    );
    expect(errorsOf(fixed.text)).toEqual([]);
  });

  it("is reported without a fix when the mode is not a word it knows or a direction is there too", () => {
    for (const loop of [
      `{ type: "loop", mode: MODE, ${keys} }`,
      `{ type: "loop", mode: "pingpong", direction: "reverse", ${keys} }`,
    ]) {
      const found = loops(file(`transform={{ rotation: ${loop} }}`));
      expect(found).toHaveLength(1);
      expect(found[0]?.fix).toBeUndefined();
    }
  });

  it("leaves what is not a loop alone: a wiggle, a loop with direction, a mode on another object", () => {
    expect(
      loops(
        file(
          `transform={{ rotation: { type: "wiggle", amount: 2 }, opacity: { type: "loop", direction: "reverse", ${keys} } }} fill={{ mode: "repeat" }}`,
        ),
      ),
    ).toEqual([]);
  });
});

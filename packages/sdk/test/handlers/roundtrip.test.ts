import { describe, expect, it } from "vitest";

import { type ActionType, buildSourceIndex, collectModule, Executor, listHandlers, loadModule } from "@uberscene/sdk";

import { fixtureExecutor, manifest, serialize } from "../helpers";
import { CASES, NO_STATE_CHANGE, OWN_FILE, SETUP, STUBS } from "./cases";

/** The executor a case runs in: the sample's, or one over the case's own file. */
function executorFor(type: ActionType): Executor {
  const text = OWN_FILE[type];
  if (text === undefined) return fixtureExecutor();
  const tree = collectModule(loadModule(text) as never, {}, { index: buildSourceIndex(text) });
  return new Executor({ tree, manifest, now: () => 0 });
}

const registered = listHandlers();

describe("every registered action", () => {
  it("has a sample case, and every case is registered", () => {
    const cased = Object.keys(CASES).sort();
    expect(registered.filter((t) => !cased.includes(t))).toEqual([]);
    expect(cased.filter((t) => !registered.includes(t as ActionType))).toEqual([]);
  });

  for (const type of registered) {
    const input = CASES[type]!;
    if (STUBS.includes(type)) {
      it(`${type} is a validated stub`, () => {
        const exec = fixtureExecutor();
        const r = exec.execute(input);
        expect(r.ok).toBe(false);
        expect(r.errors?.[0]?.message).toContain("not implemented");
      });
      continue;
    }
    it(`${type} applies, undoes and redoes`, () => {
      const exec = executorFor(type);
      for (const s of SETUP[type] ?? []) expect(exec.execute(s).ok).toBe(true);
      const before = serialize(exec.state());
      const r = exec.execute(input);
      expect(r.errors ?? []).toEqual([]);
      expect(r.ok).toBe(true);
      const after = serialize(exec.state());
      if (!NO_STATE_CHANGE.includes(type)) expect(after).not.toEqual(before);
      expect(exec.undo()?.ok).toBe(true);
      expect(serialize(exec.state())).toEqual(before);
      expect(exec.redo()?.ok).toBe(true);
      expect(serialize(exec.state())).toEqual(after);
    });
  }
});

import { readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import { listHandlers } from "@uberscene/sdk";

import { HANDLERS } from "../src/actions/handlers";
import type { Handlers, HandlerTable } from "../src/actions/registry";

const src = join(import.meta.dirname, "..", "src");

/** Every file that may hold a handlers object: the area files and each kind folder's actions. */
function handlerFiles(): string[] {
  const areas = readdirSync(join(src, "actions", "handlers"))
    .filter((f) => f.endsWith(".ts") && f !== "index.ts")
    .map((f) => join(src, "actions", "handlers", f));
  const kinds = readdirSync(join(src, "elements"), { withFileTypes: true })
    .filter((d) => d.isDirectory() && readdirSync(join(src, "elements", d.name)).includes("actions.ts"))
    .map((d) => join(src, "elements", d.name, "actions.ts"));
  return [...areas, ...kinds];
}

describe("the handler table", () => {
  it("holds each action once: no two handlers objects name the same action", async () => {
    // Loaded after the table (imported above), as the handlers are always reached through it.
    const owners = new Map<string, string[]>();
    let total = 0;
    for (const file of handlerFiles()) {
      const mod = (await import(file)) as Record<string, unknown>;
      for (const [name, value] of Object.entries(mod)) {
        if (!name.endsWith("Handlers") || typeof value !== "object" || value === null) continue;
        for (const type of Object.keys(value)) {
          owners.set(type, [...(owners.get(type) ?? []), name]);
          total++;
        }
      }
    }
    const twice = [...owners].filter(([, names]) => names.length > 1).map(([type, names]) => `${type}: ${names}`);
    expect(twice).toEqual([]);
    expect(total).toBe(Object.keys(HANDLERS).length);
  });

  it("files each handler under its own action", () => {
    for (const [type, handler] of Object.entries(HANDLERS)) expect(handler.type).toBe(type);
    expect(listHandlers()).toEqual(Object.keys(HANDLERS).sort());
  });

  it("asks the compiler for a handler for every action, under its own name", () => {
    expectTypeOf(HANDLERS).toMatchTypeOf<HandlerTable>();
    const { "clip/trim": _trim, ...missing } = HANDLERS;
    // @ts-expect-error a table without the handler of one action does not compile
    const table: HandlerTable = missing;
    expect(Object.keys(table)).not.toContain("clip/trim");
    // @ts-expect-error a handler filed under another action's name does not compile
    const misfiled: Handlers = { "clip/trim": HANDLERS["clip/split"] };
    expect(misfiled).toBeDefined();
  });
});

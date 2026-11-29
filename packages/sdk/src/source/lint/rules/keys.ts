// Two keys of a list of points move point by point only when they have as many points; otherwise the shape jumps at
// the second key. That is legal (a cut to another shape), but written by mistake it looks like a morph that fails, so
// it is reported where it is written. Which values are lists of points comes from the kind's key paths (`blend`), not
// from a kind name.
import { keyPathsOf } from "@uberscene/kit/schema";

import type { Json } from "../../../patches/types";
import type { SourceIndex } from "../../index";
import type { Diagnostic } from "../index";
import type { Rule } from "./index";

export const morphPointCount: Rule = {
  name: "morph-point-count",
  check: (index: SourceIndex) => {
    const out: Diagnostic[] = [];
    for (const site of index.elements.values()) {
      for (const keyPath of keyPathsOf(site.kind)) {
        if (keyPath.blend !== "points") continue;
        const [head, ...rest] = keyPath.path.split(".");
        const prop = head === undefined ? undefined : site.props.get(head);
        if (!prop) continue;
        const keys = rest.reduce<Json | undefined>(
          (v, k) => (v !== null && typeof v === "object" && !Array.isArray(v) ? v[k] : undefined),
          prop.literal,
        );
        if (!Array.isArray(keys)) continue;
        for (let i = 1; i < keys.length; i++) {
          const a = countOf(keys[i - 1]),
            b = countOf(keys[i]);
          if (!a || !b || a.count === b.count) continue;
          out.push({
            rule: "morph-point-count",
            severity: "warning",
            message:
              `${keyPath.path}: the keys at ${a.at}s and ${b.at}s have ${a.count} and ${b.count} points, so the shape ` +
              `jumps at ${b.at}s instead of morphing; give both keys the same number of points (repeat a point ` +
              `where one has fewer)`,
            range: prop.valueRange ?? prop.range,
            id: site.id,
            prop: keyPath.path,
          });
        }
      }
    }
    return out;
  },
};

/** A key's time and how many points its value holds, or null when it is not a key of a point list. */
function countOf(key: Json | undefined): { at: number; count: number } | null {
  if (key === null || typeof key !== "object" || Array.isArray(key)) return null;
  const { at, value } = key;
  return typeof at === "number" && Array.isArray(value) ? { at, count: value.length } : null;
}

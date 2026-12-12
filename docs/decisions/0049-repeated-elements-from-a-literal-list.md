# 0049. Repeated elements from a literal list

> Status: accepted. Loosens 0002, fixed vocabulary and literal ids (not kept in this repository), in one place: elements
> written once in a `.map` over a literal list have ids the editor finds.

## Context

A carousel slide shows three frames of a short, one under each thumbnail. The three `<Clip>`s differ only in id, the
moment of the footage and the box, so the file wrote them out one by one. Written in a `.map`, they played the same,
but the editor could not find one by its id or write an edit back, because the index only knew literal ids.

## Decision

**A `.map` in the file's own JSX over a list declared at the top as `const NAME = [ … ] as const` makes one element per
entry.** Each entry is an object of literals. The element's id is read from a field of the entry (`id={shot.id}`), or
is a template literal of fields (``id={`shot-${shot.key}`}``); each field it reads is a string or a number in every
entry.

- **The index expands it.** One site per entry, under the entry's id, with its parent and its place among its
  siblings. A prop that is a plain read of a field stands at the entry's value. Everything that finds an element by id
  finds these.
- **Entry, else unroll.** An edit to a prop that reads the entry writes the entry, when that field is read once in the
  map and the list nowhere else. Any other edit writes the map out as one element per entry first, then makes the edit
  there. `source/unroll` does that on purpose.
- **The rest is said, not refused.** Any other `.map` in the default export that makes elements is a `literal-ids`
  warning that says what it lacks. Such elements played before this record and still do; making them an error would
  break files that work.

## Consequences

- Several elements that differ only by data are written once, and stay editable.
- The list holds only literals, so a value computed from other code (a box from a function) goes in the element's
  props, where the index or the map's index parameter can reach it.

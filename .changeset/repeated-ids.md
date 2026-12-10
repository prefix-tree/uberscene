---
"@uberscene/sdk": minor
---

Elements written once in a `.map` over a list the file declares at the top as `const LIST = [ … ] as const` are now
elements the editor edits. Each entry is a literal object, and the element's id is read from a field of the entry
(`id={shot.id}`, or a template literal of fields). The source index gives each entry a site of its own under that id.
An edit to a prop that reads the entry (`in={shot.at}`) writes that entry of the list. Any other edit writes the map
out as one element per entry first, then makes the edit there. The new `source/unroll` action does that on purpose.
`literal-ids` now warns about any other `.map` in the default export that makes elements, and says what it lacks;
`unique-ids` checks the ids the entries give.

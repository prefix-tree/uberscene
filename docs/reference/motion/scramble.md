---
editLink: false
---

# Scramble

A word whose letters flicker through random glyphs and settle one by one, as if decoded.

<Example src="previews/motion/scramble" alt="Scramble">

<<< @/../examples/showcase/motion/scramble.tsx

</Example>

**What it conveys:** A signal coming through: the word is found, not just shown.

## Use it when

- A title card or a reveal over music.
- Tech, spy or sci-fi openers.

## Values

| | Value | |
|---|---|---|
| animation | `{ type: "scramble", in: 0.4, stagger: 0.12, step: 1 / 15 }` | the first letter settles at 0.4 s, then one every 0.12 s; glyphs change every two frames |

## Ask your agent

> Decode the title from random glyphs: animation=&#123;&#123; type: "scramble", in: 0.4, stagger: 0.12 }}.

**Goes with:** [Typewriter](/reference/motion/typewriter) · [Hits on the beat](/reference/motion/kinetic-beats)

[All techniques](/reference/motion/) · [Motion across cuts](/guide/animation)

---
editLink: false
---

# Parallax

Layers move the same way at different speeds: near ones fast, far ones slow.

<Example src="previews/motion/parallax" alt="Parallax">

<<< @/../examples/showcase/motion/parallax.tsx

</Example>

**What it conveys:** Depth in a flat picture.

## Use it when

- Graphics or cut-out layers that look flat.
- An opener or a title over layered art.

## Values

| | Value | |
|---|---|---|
| distances | `60, 160 and 320 px` | far, middle and near layers, over the same 3 s |
| under a camera | `depth={3}` | on a track in a `<Camera>`: one camera move, each track its share ([depth](/guide/camera#depth)) |

## Ask your agent

> Move three rows of shapes the same way over 3 s: the far row 60 px, the middle 160, the near 320.

**Goes with:** [Pan](/reference/motion/pan)

[All techniques](/reference/motion/) · [Motion across cuts](/guide/animation)

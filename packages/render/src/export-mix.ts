// The soundtrack as an export writes it, wherever it is mixed (in the page, or here from the native decoder's sound):
// the composition's audio plan, mixed block by block, each block measured and then clamped to full scale.
import { type AudioOccurrence, buildAudioPlan, makeNestedResolver } from "@uberscene/player/engine";
import { hasProp, type ResolvedState } from "@uberscene/sdk";

import { clippingWarning, createLoudnessMeter } from "./loudness";
import { type MixedBlock, mixPlan, type PcmProvider } from "./mixer";

/** The sample rate a composition's soundtrack is mixed at: its `sampleRate` prop, else 48 kHz. */
export function soundtrackRate(state: ResolvedState): number {
  const composition = state.items.get(state.composition.id);
  return (composition && hasProp(composition, "sampleRate") ? composition.props.sampleRate : undefined) ?? 48000;
}

/** What sounds in composition seconds [from, to), nested compositions included. */
export function soundtrackPlan(state: ResolvedState, from: number, to: number): readonly AudioOccurrence[] {
  return buildAudioPlan(
    state,
    from,
    to,
    makeNestedResolver(() => state),
  );
}

export interface ExportMix {
  /** The blocks, clamped to [-1, 1]. Measured before the clamp, so the mix runs once and the file sounds as it did. */
  readonly blocks: AsyncGenerator<MixedBlock, void, unknown>;
  /** Once the blocks are done: the warning for sound the clamp cut, or null. */
  clipping(): string | null;
}

export function exportMix(
  plan: readonly AudioOccurrence[],
  pcm: PcmProvider,
  options: { readonly sampleRate: number; readonly from: number; readonly to: number },
): ExportMix {
  const meter = createLoudnessMeter(options.sampleRate);
  async function* blocks(): AsyncGenerator<MixedBlock, void, unknown> {
    for await (const block of mixPlan(plan, pcm, { ...options, clamp: false })) {
      meter.add(block.left, block.right);
      for (const channel of [block.left, block.right])
        for (let i = 0; i < channel.length; i++) channel[i] = Math.max(-1, Math.min(1, channel[i] as number));
      yield block;
    }
  }
  return { blocks: blocks(), clipping: () => clippingWarning(meter.result(), options.from) };
}

/** A block as interleaved stereo float, the native encoder's input. */
export function interleaved(block: MixedBlock): Float32Array {
  const n = block.left.length;
  const out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    out[2 * i] = block.left[i] as number;
    out[2 * i + 1] = block.right[i] as number;
  }
  return out;
}

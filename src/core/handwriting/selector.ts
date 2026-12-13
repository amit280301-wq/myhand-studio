import { createRng, type Rng } from "../random/prng";

interface CharState {
  rng: Rng;
  count: number;
  bag: number[];
  last: number;
}

/**
 * Picks variants so that repeated letters do not look copied: every variant is used
 * once before any is reused, and the same one never appears twice in a row (unless
 * there is only one). The choice depends only on the seed, the character and how
 * often that character has appeared.
 */
export class VariantSelector {
  readonly #seed: number;
  readonly #states = new Map<string, CharState>();

  constructor(seed: number) {
    this.#seed = seed;
  }

  /** Index in [0, variantCount). */
  next(char: string, variantCount: number): number {
    if (!Number.isInteger(variantCount) || variantCount < 1) {
      throw new Error(`VariantSelector: no variants for "${char}"`);
    }
    let state = this.#states.get(char);
    if (!state) {
      state = { rng: createRng(this.#seed, char), count: variantCount, bag: [], last: -1 };
      this.#states.set(char, state);
    }
    if (state.count !== variantCount) {
      state.count = variantCount;
      state.bag = [];
    }
    if (state.bag.length === 0) {
      state.bag = state.rng.shuffle(Array.from({ length: variantCount }, (_, i) => i));
      const end = state.bag.length - 1;
      if (end > 0 && state.bag[end] === state.last) state.bag.unshift(state.bag.pop()!);
    }
    state.last = state.bag.pop()!;
    return state.last;
  }
}

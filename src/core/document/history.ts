/** Snapshots for undo and redo, the newest last. */
export interface History<T> {
  past: readonly T[];
  future: readonly T[];
  /** The last change, which the next one may continue. */
  last: { tag: string; at: number } | null;
}

export const EMPTY_HISTORY: History<never> = { past: [], future: [], last: null };

export const HISTORY_LIMIT = 50;
/** In milliseconds. */
const PAUSE = 600;

/**
 * Remembers the state before a change. Changes with the same tag that follow each other without a
 * pause, as while typing or pulling a slider, are undone together. `at` is in milliseconds.
 */
export function record<T>({ past, last }: History<T>, before: T, tag: string | null, at: number): History<T> {
  const continues = tag !== null && last?.tag === tag && at - last.at < PAUSE;
  return {
    past: continues ? past : [...past, before].slice(-HISTORY_LIMIT),
    future: [],
    last: tag === null ? null : { tag, at },
  };
}

export interface Step<T> {
  history: History<T>;
  value: T;
}

/** The state before the last change, or null if there is none. */
export function undo<T>({ past, future }: History<T>, current: T): Step<T> | null {
  if (past.length === 0) return null;
  return { value: past.at(-1)!, history: { past: past.slice(0, -1), future: [...future, current], last: null } };
}

export function redo<T>({ past, future }: History<T>, current: T): Step<T> | null {
  if (future.length === 0) return null;
  return { value: future.at(-1)!, history: { past: [...past, current], future: future.slice(0, -1), last: null } };
}

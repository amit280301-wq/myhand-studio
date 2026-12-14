import { useCallback, useRef, useState } from "react";

/** Runs one async job at a time from the user's view: only the newest result is used. */
export function useTask(failure: string): {
  busy: boolean;
  error: string | null;
  clearError(): void;
  run<T>(job: () => Promise<T>, onDone: (result: T) => void): void;
} {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const newest = useRef(0);
  const run = useCallback(
    <T>(job: () => Promise<T>, onDone: (result: T) => void): void => {
      const id = ++newest.current;
      setBusy(true);
      setError(null);
      job()
        .then((result) => {
          if (id === newest.current) onDone(result);
        })
        .catch((e: unknown) => {
          if (id === newest.current) setError(`${failure}: ${e instanceof Error ? e.message : String(e)}`);
        })
        .finally(() => {
          if (id === newest.current) setBusy(false);
        });
    },
    [failure],
  );
  const clearError = useCallback(() => setError(null), []);
  return { busy, error, clearError, run };
}

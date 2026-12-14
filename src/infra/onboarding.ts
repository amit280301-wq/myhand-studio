/** Where the visitor is in the getting-started guide, kept in localStorage. */
export interface OnboardingState {
  completed: boolean;
  skipped: boolean;
  /** 0-based, so that the guide goes on where it was left: filling in the sheets can take days. */
  step: number;
}

const KEY = "myhand-onboarding";
const INITIAL: OnboardingState = { completed: false, skipped: false, step: 0 };

/** Never fails: without localStorage, or with a damaged entry, the guide simply starts over. */
export function load(): OnboardingState {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Record<keyof OnboardingState, unknown>> | null;
    const step = saved?.step;
    return {
      completed: saved?.completed === true,
      skipped: saved?.skipped === true,
      step: typeof step === "number" && Number.isInteger(step) && step >= 0 ? step : 0,
    };
  } catch {
    return INITIAL;
  }
}

export function save(state: OnboardingState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Private mode or blocked storage: the guide works, it is just not remembered.
  }
}

export const complete = (): void => save({ ...load(), completed: true, step: 0 });
/** Keeps the step, for reopening the guide later. */
export const skip = (): void => save({ ...load(), skipped: true });
export const reset = (): void => save(INITIAL);

/** Whoever has their own handwriting here never has to see the guide again. */
export const shouldAutoShowOnboarding = (state: { completed: boolean; skipped: boolean; hasRealProfile: boolean }): boolean =>
  !state.completed && !state.skipped && !state.hasRealProfile;

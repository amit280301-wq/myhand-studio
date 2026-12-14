import { useEffect, useState } from "react";
import { isPureDemo } from "../../core/handwriting/roster";
import * as store from "../../infra/onboarding";
import { loadProfiles } from "../../infra/profileStore";
import { STEP_COUNT } from "./steps";

export interface Onboarding {
  /** 0 is the welcome; null while the guide is closed. */
  step: number | null;
  open(): void;
  goTo(step: number): void;
  skip(): void;
  complete(): void;
}

const savedStep = (): number => Math.min(store.load().step, STEP_COUNT - 1);

/** Opens the guide by itself for new visitors only. */
export function useOnboarding(): Onboarding {
  const [step, setStep] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadProfiles()
      .then(({ profiles }) => {
        const hasRealProfile = profiles.some((profile) => !isPureDemo(profile));
        if (!cancelled && store.shouldAutoShowOnboarding({ ...store.load(), hasRealProfile })) setStep(savedStep());
      })
      // Whether there is a profile is unknown then, and the app itself reports the error.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return {
    step,
    open: () => setStep(savedStep()),
    goTo: (next) => {
      store.save({ ...store.load(), step: next });
      setStep(next);
    },
    skip: () => {
      store.skip();
      setStep(null);
    },
    complete: () => {
      store.complete();
      setStep(null);
    },
  };
}

import { STEPS, STEP_COUNT, type Place } from "./steps";

export function GuideProgress({ step }: { step: number }) {
  return (
    <div className="guide-progress">
      <span aria-live="polite">שלב {step + 1} מתוך {STEP_COUNT}</span>
      <progress aria-hidden="true" value={step + 1} max={STEP_COUNT} />
    </div>
  );
}

interface Props {
  /** From 1; the welcome is step 0. */
  step: number;
  onStep(step: number): void;
  onOpen(place: Place): void;
  onSkip(): void;
  onFinish(): void;
}

/** One step of the guide, above the page it talks about. */
export function GuideBar({ step, onStep, onOpen, onSkip, onFinish }: Props) {
  const { title, text, tips, action } = STEPS[step - 1]!;
  return (
    <section className="panel guide-bar" aria-label="איך מתחילים?">
      <div className="guide-head">
        <GuideProgress step={step} />
        <button className="link" onClick={onSkip}>דלג</button>
      </div>
      <h2>{title}</h2>
      <p>{text}</p>
      <ul>
        {tips.map((tip) => <li key={tip}>{tip}</li>)}
      </ul>
      <div className="profile-row">
        <button className="guide-action" onClick={() => onOpen(action.place)}>{action.label}</button>
        <span className="spacer" />
        <button onClick={() => onStep(step - 1)}>הקודם</button>
        {step < STEP_COUNT - 1 ? (
          <button className="primary" onClick={() => onStep(step + 1)}>הבא</button>
        ) : (
          <button className="primary" onClick={onFinish}>סיום</button>
        )}
      </div>
    </section>
  );
}

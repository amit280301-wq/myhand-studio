import { isPureDemo } from "../../core/handwriting/roster";
import type { HandwritingProfile } from "../../core/handwriting/types";

/** Shown for as long as the document is written in the demo handwriting. */
export function DemoNotice({ profile, onOpenHandwriting }: { profile: HandwritingProfile; onOpenHandwriting(): void }) {
  if (!isPureDemo(profile)) return null;
  return (
    <div className="demo-notice" role="status">
      <span className="badge">דמו</span>
      <span>המסמך נכתב בכתב יד לדוגמה, לא בכתב שלך.</span>
      <button onClick={onOpenHandwriting}>יצירת הכתב שלי</button>
    </div>
  );
}

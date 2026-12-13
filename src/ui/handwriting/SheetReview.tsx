import { useState } from "react";
import type { ExtractedGlyph } from "../../core/handwriting/extract/extractSheet";
import { GlyphView } from "./GlyphView";

interface Props {
  glyphs: readonly ExtractedGlyph[];
  profileName: string;
  onSave(accepted: ExtractedGlyph[]): void;
  onCancel(): void;
}

/** Everything read from the sheets, accepted unless the user rejects it. */
export function SheetReview({ glyphs, profileName, onSave, onCancel }: Props) {
  const [rejected, setRejected] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string): void =>
    setRejected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const chars = [...new Set(glyphs.map((g) => g.char))];
  const accepted = glyphs.filter((g) => !rejected.has(g.variant.id));
  const flagged = glyphs.filter((g) => g.touchesEdge).length;

  return (
    <section className="panel review">
      <div className="review-head">
        <div>
          <h2>בדיקת התווים שזוהו</h2>
          <p>
            לחצו על גרסה כדי לדחות אותה או להחזיר אותה.
            {flagged > 0 && <span className="warning-text"> {flagged} נוגעות בשולי המשבצת ואולי נחתכו.</span>}
          </p>
        </div>
        <button onClick={() => setRejected(new Set())} disabled={rejected.size === 0}>אישור הכול</button>
        <button onClick={() => setRejected(new Set(glyphs.map((g) => g.variant.id)))}>דחיית הכול</button>
        <button onClick={onCancel}>ביטול</button>
        <button className="primary" disabled={accepted.length === 0} onClick={() => onSave(accepted)}>
          הוספת {accepted.length} גרסאות אל ״{profileName}״
        </button>
      </div>
      <div className="review-grid">
        {chars.map((char) => (
          <div key={char} className="review-char">
            <bdi className="review-label">{char}</bdi>
            <div className="tiles">
              {glyphs.filter((g) => g.char === char).map(({ variant, attempt, touchesEdge }) => (
                <button
                  key={variant.id}
                  className={`tile${touchesEdge ? " tile-flagged" : ""}`}
                  aria-pressed={!rejected.has(variant.id)}
                  aria-label={`${char}, גרסה ${attempt + 1}${touchesEdge ? ", נוגעת בשוליים" : ""}`}
                  onClick={() => toggle(variant.id)}
                >
                  <GlyphView variant={variant} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

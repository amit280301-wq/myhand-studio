import { TARGET_VARIANTS, type GlyphVariant } from "../../core/handwriting/types";
import { GlyphView } from "./GlyphView";

const SOURCE_LABELS: Record<GlyphVariant["source"], string> = { demo: "דוגמה", pad: "ציור", sheet: "דף כיול" };

interface Props {
  char: string;
  variants: readonly GlyphVariant[];
  /** null: these variants cannot be deleted. */
  onDelete: ((id: string) => void) | null;
}

export function VariantList({ char, variants, onDelete }: Props) {
  const own = variants.filter((v) => v.source !== "demo").length;
  return (
    <div className="variants">
      <div className="variants-head">
        <h3>גרסאות שמורות</h3>
        <span>
          {own} מתוך {TARGET_VARIANTS}
        </span>
      </div>
      {variants.length === 0 ? (
        <p className="empty">אין עדיין גרסאות. כתבו את התו למעלה ושמרו.</p>
      ) : (
        <ul className="tiles">
          {variants.map((variant, i) => (
            <li key={variant.id} className="tile">
              <GlyphView variant={variant} />
              <small>{SOURCE_LABELS[variant.source]}</small>
              {onDelete && (
                <button className="tile-delete" aria-label={`מחיקת גרסה ${i + 1} של ${char}`} onClick={() => onDelete(variant.id)}>
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

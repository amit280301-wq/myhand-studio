import { useState } from "react";
import type { ImageAsset } from "../../core/layout/scene";
import type { PageMeasurement } from "../../core/style/measure";
import type { StyleValues } from "../../core/style/pageStyle";
import { A4 } from "../../core/types";
import { NumberField } from "../components/NumberField";
import { useAssetUrl } from "../components/useAssetUrl";

const GUESS_LABELS: Record<PageMeasurement["guessed"][number], string> = {
  linePitch: "גובה שורה",
  sectionIndent: "הזחה",
  bottom: "שוליים תחתונים",
};

interface Props {
  image: ImageAsset;
  measurement: PageMeasurement;
  busy: boolean;
  onSave(name: string, values: StyleValues): void;
  onCancel(): void;
}

/** The measured values drawn over the page, to correct and confirm before saving. */
export function StyleReview({ image, measurement, busy, onSave, onCancel }: Props) {
  const url = useAssetUrl(image);
  const [values, setValues] = useState(measurement.values);
  const [name, setName] = useState("הסגנון שלי");
  const set = (change: Partial<StyleValues>): void => setValues((v) => ({ ...v, ...change }));
  const setMargin = (side: keyof StyleValues["margins"]) => (value: number): void =>
    setValues((v) => ({ ...v, margins: { ...v.margins, [side]: value } }));

  const { margins, linePitch, sectionIndent, background } = values;
  const height = (image.height / image.width) * A4.width;
  const right = A4.width - margins.right;
  const bottom = height - margins.bottom;
  let baselines = "";
  for (let y = margins.top; y <= bottom; y += linePitch) baselines += `M${margins.left} ${y}H${right}`;

  return (
    <form
      className="style-review"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(name.trim(), values);
      }}
    >
      <svg viewBox={`0 0 ${A4.width} ${height}`} role="img" aria-label="הדף עם הערכים שנמדדו">
        {url && <image href={url} width={A4.width} height={height} preserveAspectRatio="none" />}
        <path className="measured-lines" d={baselines} />
        <path className="measured-indent" d={`M${right - sectionIndent} ${margins.top - linePitch}V${bottom}`} />
        <path className="measured-margins" d={`M${margins.left} 0V${height}M${right} 0V${height}M0 ${margins.top}H${A4.width}M0 ${bottom}H${A4.width}`} />
      </svg>
      <div className="style-fields">
        <p className="hint">בדקו שהקווים יושבים על הכתב, ותקנו לפי הצורך (בנקודות).</p>
        {measurement.guessed.length > 0 && (
          <p className="notice notice-warning">
            לא נמצאו בדף, ולכן מולאו בברירת מחדל: {measurement.guessed.map((key) => GUESS_LABELS[key]).join(", ")}
          </p>
        )}
        <NumberField label="שורה ראשונה" min={0} max={200} value={margins.top} onChange={setMargin("top")} />
        <NumberField label="שוליים תחתונים" min={0} max={200} value={margins.bottom} onChange={setMargin("bottom")} />
        <NumberField label="שוליים ימניים" min={0} max={200} value={margins.right} onChange={setMargin("right")} />
        <NumberField label="שוליים שמאליים" min={0} max={200} value={margins.left} onChange={setMargin("left")} />
        <NumberField label="גובה שורה" min={14} max={50} step={0.1} value={linePitch} onChange={(v) => set({ linePitch: v })} />
        <NumberField label="הזחת סעיף" min={0} max={80} value={sectionIndent} onChange={(v) => set({ sectionIndent: v })} />
        <label className="number-field">
          <span>נייר</span>
          <select value={background} onChange={(e) => set({ background: e.target.value as StyleValues["background"] })}>
            <option value="ruled">שורות</option>
            <option value="grid">משבצות</option>
            <option value="blank">חלק</option>
          </select>
        </label>
        <label className="number-field">
          <span>שם</span>
          <input name="style-name" dir="auto" required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="style-row">
          <button type="submit" className="primary" disabled={busy || name.trim() === ""}>
            אישור ושמירה
          </button>
          <button type="button" onClick={onCancel}>
            ביטול
          </button>
        </div>
      </div>
    </form>
  );
}

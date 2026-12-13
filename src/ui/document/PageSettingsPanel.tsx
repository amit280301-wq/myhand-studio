import type { PageSettings } from "../../core/document/document";
import type { LabelMark } from "../../core/layout/edits";
import { BLACK_INK, BLUE_INK } from "../../core/layout/options";
import type { Rgb } from "../../core/types";
import { readImageAsset } from "../../infra/imageAssets";
import { cssColor } from "../../infra/scenePng";
import { FileButton, IMAGE_OR_PDF } from "../components/FileButton";
import { NumberField } from "../components/NumberField";
import { Slider } from "../components/Slider";
import { useTask } from "../components/useTask";

const BACKGROUNDS: readonly (readonly [PageSettings["background"], string])[] = [
  ["ruled", "שורות"],
  ["grid", "משבצות"],
  ["blank", "חלק"],
  ["image", "תמונה משלי"],
];

export const LABEL_MARKS: readonly (readonly [LabelMark, string])[] = [
  ["none", "ללא"],
  ["circle", "עיגול"],
  ["underline", "קו תחתון"],
];

const INKS: readonly (readonly [string, Rgb])[] = [
  ["כחול", BLUE_INK],
  ["שחור", BLACK_INK],
  ["אדום", [0.75, 0.12, 0.14]],
];

const MARGINS: readonly (readonly [keyof PageSettings["margins"], string])[] = [
  ["top", "עליון"],
  ["bottom", "תחתון"],
  ["right", "ימני"],
  ["left", "שמאלי"],
];

const toHex = (rgb: Rgb): string => `#${rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("")}`;
const fromHex = (hex: string): Rgb => {
  const part = (at: number): number => parseInt(hex.slice(at, at + 2), 16) / 255;
  return [part(1), part(3), part(5)];
};
const points = (value: number): string => `${+value.toFixed(1)}`;

interface Props {
  page: PageSettings;
  onChange(change: Partial<PageSettings>): void;
}

/** Paper, ink and spacing. Lengths are in points. */
export function PageSettingsPanel({ page, onChange }: Props) {
  const { busy, error, run } = useTask("טעינת הרקע נכשלה");
  return (
    <div className="page-settings">
      <label className="field">
        נייר
        <select
          value={page.background}
          onChange={(e) => onChange({ background: e.target.value as PageSettings["background"] })}
        >
          {BACKGROUNDS.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {page.background === "image" && (
        <FileButton
          label={busy ? "טוען…" : page.backgroundImage ? "החלפת תמונת הרקע" : "בחירת תמונת רקע"}
          accept={IMAGE_OR_PDF}
          disabled={busy}
          onFile={(file) => run(() => readImageAsset(file), (backgroundImage) => onChange({ backgroundImage }))}
        />
      )}
      {error && <p className="notice notice-error">{error}</p>}
      <div className="inks" role="group" aria-label="צבע דיו">
        <span>דיו</span>
        {INKS.map(([name, ink]) => (
          <button
            key={name}
            className="swatch"
            style={{ background: cssColor(ink) }}
            aria-label={name}
            title={name}
            aria-pressed={toHex(ink) === toHex(page.ink)}
            onClick={() => onChange({ ink })}
          />
        ))}
        <input
          type="color"
          aria-label="צבע אחר"
          title="צבע אחר"
          value={toHex(page.ink)}
          onChange={(e) => onChange({ ink: fromHex(e.target.value) })}
        />
      </div>
      <Slider label="גודל כתב" min={5} max={18} step={0.5} value={page.glyphSize} format={points} onChange={(glyphSize) => onChange({ glyphSize })} />
      <Slider label="עובי עט" min={0.5} max={2.5} step={0.05} value={page.penWidth} format={(v) => v.toFixed(2)} onChange={(penWidth) => onChange({ penWidth })} />
      <Slider label="גובה שורה" min={14} max={50} step={0.5} value={page.linePitch} format={points} onChange={(linePitch) => onChange({ linePitch })} />
      <Slider
        label="ריווח פסקאות"
        // Only whole lines keep the writing on printed rules.
        step={page.background === "ruled" || page.background === "grid" ? 1 : 0.25}
        value={page.paragraphSpacing}
        format={(v) => `${v} ש׳`}
        onChange={(paragraphSpacing) => onChange({ paragraphSpacing })}
      />
      <label className="field">
        נוסחאות בשורה נפרדת
        <select
          value={page.mathAlign}
          onChange={(e) => onChange({ mathAlign: e.target.value as PageSettings["mathAlign"] })}
        >
          <option value="center">במרכז</option>
          <option value="left">בצד שמאל</option>
        </select>
      </label>
      <label className="field">
        סימון סעיפים
        <select value={page.labelMark} onChange={(e) => onChange({ labelMark: e.target.value as LabelMark })}>
          {LABEL_MARKS.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <Slider label="הזחת סעיף" min={0} max={80} step={1} value={page.sectionIndent} format={points} onChange={(sectionIndent) => onChange({ sectionIndent })} />
      <fieldset className="margins">
        <legend>שוליים (נק׳)</legend>
        {MARGINS.map(([side, label]) => (
          <NumberField
            key={side}
            label={label}
            min={0}
            max={200}
            value={page.margins[side]}
            onChange={(value) => onChange({ margins: { ...page.margins, [side]: value } })}
          />
        ))}
      </fieldset>
    </div>
  );
}

import { useDeferredValue, useMemo } from "react";
import { layoutDocument } from "../../core/layout/layout";
import type { Variation } from "../../core/layout/options";
import { useProfiles } from "../handwriting/useProfiles";
import { ExportButtons } from "./ExportButtons";
import { PageView } from "./PageView";
import { scaledVariation, type StudioSettings } from "./settings";

const VARIATION_LABELS: readonly (readonly [keyof Variation, string])[] = [
  ["size", "גודל"],
  ["slant", "נטייה"],
  ["baseline", "סטייה מהשורה"],
  ["spacing", "ריווח מילים"],
  ["strokeWidth", "עובי קו"],
  ["ink", "עוצמת דיו"],
];

const BACKGROUNDS: readonly (readonly [StudioSettings["background"], string])[] = [
  ["ruled", "שורות"],
  ["grid", "משבצות"],
  ["blank", "חלק"],
];

interface Props {
  settings: StudioSettings;
  onChange(settings: StudioSettings): void;
}

export function StudioPage({ settings, onChange }: Props) {
  const { data, error } = useProfiles();
  const profile = data?.active;
  // Typing and dragging stay smooth; the preview catches up when there is time.
  const shown = useDeferredValue(settings);
  const scene = useMemo(
    () =>
      profile &&
      layoutDocument(shown.text, profile, {
        seed: shown.seed,
        background: shown.background,
        variation: scaledVariation(shown),
      }),
    [profile, shown],
  );
  if (!profile || !scene) return <p className={error ? "notice notice-error" : "notice"}>{error ?? "טוען…"}</p>;

  const set = (change: Partial<StudioSettings>): void => onChange({ ...settings, ...change });
  return (
    <div className="studio">
      <section className="panel studio-controls">
        <ExportButtons scene={scene} />
        <label className="studio-text">
          <span>טקסט</span>
          <textarea dir="rtl" value={settings.text} onChange={(e) => set({ text: e.target.value })} spellCheck={false} />
        </label>
        {scene.warnings.length > 0 && (
          <div className="notice notice-warning" role="status">
            <p>
              תווים שחסרים בכתב "{profile.name}":{" "}
              {scene.warnings.map(({ char, count }) => (
                <bdi key={char} className="missing-char">
                  {char}
                  {count > 1 && <small> ×{count}</small>}
                </bdi>
              ))}
            </p>
          </div>
        )}
        <div className="seed-row">
          <Slider label="זרע אקראי" min={1} max={200} step={1} value={settings.seed} format={String} onChange={(seed) => set({ seed })} />
          <button onClick={() => set({ seed: (settings.seed % 200) + 1 })}>כתיבה מחדש</button>
        </div>
        <Slider label="שונות כללית" value={settings.amount} onChange={(amount) => set({ amount })} />
        <details>
          <summary>שונות לפי תכונה</summary>
          {VARIATION_LABELS.map(([key, label]) => (
            <Slider
              key={key}
              label={label}
              value={settings.variation[key]}
              onChange={(value) => set({ variation: { ...settings.variation, [key]: value } })}
            />
          ))}
        </details>
        <label className="field">
          נייר
          <select
            value={settings.background}
            onChange={(e) => set({ background: e.target.value as StudioSettings["background"] })}
          >
            {BACKGROUNDS.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </section>
      <section className="studio-preview" aria-label="תצוגה מקדימה">
        {scene.pages.map((page, i) => (
          <figure key={i}>
            <PageView page={page} ink={scene.ink} images={scene.images} label={`עמוד ${i + 1}`} />
            <figcaption>
              עמוד {i + 1} מתוך {scene.pages.length}
            </figcaption>
          </figure>
        ))}
      </section>
    </div>
  );
}

interface SliderProps {
  label: string;
  value: number;
  onChange(value: number): void;
  min?: number;
  max?: number;
  step?: number;
  format?(value: number): string;
}

const percent = (value: number): string => `${Math.round(value * 100)}%`;

function Slider({ label, value, onChange, min = 0, max = 2, step = 0.05, format = percent }: SliderProps) {
  return (
    <label className="slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output>{format(value)}</output>
    </label>
  );
}

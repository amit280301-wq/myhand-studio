import type { StudioDocument } from "../../core/document/document";
import type { Variation } from "../../core/layout/options";
import { Slider } from "../components/Slider";
import { MissingGlyphs } from "../document/MissingGlyphs";
import { PageSettingsPanel } from "../document/PageSettingsPanel";
import { ScenePreview } from "../document/ScenePreview";
import type { UpdateDocument } from "../document/useDocument";
import { useScene } from "../document/useScene";
import { ExportButtons } from "./ExportButtons";

const VARIATION_LABELS: readonly (readonly [keyof Variation, string])[] = [
  ["size", "גודל"],
  ["slant", "נטייה"],
  ["baseline", "סטייה מהשורה"],
  ["spacing", "ריווח מילים"],
  ["strokeWidth", "עובי קו"],
  ["ink", "עוצמת דיו"],
];

interface Props {
  document: StudioDocument;
  onUpdate: UpdateDocument;
}

export function StudioPage({ document, onUpdate }: Props) {
  const { scene, profile, error } = useScene(document);
  if (!profile || !scene) return <p className={error ? "notice notice-error" : "notice"}>{error ?? "טוען…"}</p>;

  const set = (change: Partial<StudioDocument>): void => onUpdate((d) => ({ ...d, ...change }));
  return (
    <div className="studio">
      <section className="panel studio-controls">
        <ExportButtons scene={scene} />
        <label className="studio-text">
          <span>טקסט</span>
          <textarea dir="rtl" value={document.text} onChange={(e) => set({ text: e.target.value })} spellCheck={false} />
        </label>
        <MissingGlyphs warnings={scene.warnings} profileName={profile.name} />
        <div className="seed-row">
          <Slider label="זרע אקראי" min={1} max={200} step={1} value={document.seed} format={String} onChange={(seed) => set({ seed })} />
          <button onClick={() => set({ seed: (document.seed % 200) + 1 })}>כתיבה מחדש</button>
        </div>
        <Slider label="שונות כללית" value={document.amount} onChange={(amount) => set({ amount })} />
        <details>
          <summary>שונות לפי תכונה</summary>
          {VARIATION_LABELS.map(([key, label]) => (
            <Slider
              key={key}
              label={label}
              value={document.variation[key]}
              onChange={(value) => onUpdate((d) => ({ ...d, variation: { ...d.variation, [key]: value } }))}
            />
          ))}
        </details>
        <details>
          <summary>הגדרות עמוד</summary>
          <PageSettingsPanel
            page={document.page}
            onChange={(change) => onUpdate((d) => ({ ...d, page: { ...d.page, ...change } }))}
          />
        </details>
      </section>
      <ScenePreview scene={scene} />
    </div>
  );
}

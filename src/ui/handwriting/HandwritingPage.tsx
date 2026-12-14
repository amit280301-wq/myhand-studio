import { useState } from "react";
import { coverageReport } from "../../core/handwriting/coverage";
import { removeVariant } from "../../core/handwriting/profile";
import { CalibrationPanel } from "./CalibrationPanel";
import { CapturePad } from "./CapturePad";
import { CharPicker } from "./CharPicker";
import { ProfileBar } from "./ProfileBar";
import { useProfiles } from "./useProfiles";
import { VariantList } from "./VariantList";

export type Mode = "draw" | "sheet";

export function HandwritingPage({ mode, onMode }: { mode: Mode; onMode(mode: Mode): void }) {
  const { data, error } = useProfiles();
  const [char, setChar] = useState("א");
  if (!data) return <p className={error ? "notice notice-error" : "notice"}>{error ?? "טוען…"}</p>;

  const { active, target, update } = data;
  const report = coverageReport(active);
  return (
    <div className="handwriting">
      <ProfileBar data={data} report={report} />
      {error && <p className="notice notice-error">{error}</p>}
      <div className="segmented" role="tablist" aria-label="דרך הוספת תווים">
        <button role="tab" aria-selected={mode === "draw"} onClick={() => onMode("draw")}>
          ציור תו אחר תו
        </button>
        <button role="tab" aria-selected={mode === "sheet"} onClick={() => onMode("sheet")}>
          דף כיול
        </button>
      </div>
      {mode === "draw" ? (
        <div className="draw-layout">
          <CharPicker profile={active} report={report} selected={char} onSelect={setChar} />
          <section className="panel editor">
            <CapturePad
              // A new character or profile starts with an empty pad.
              key={`${target.id}/${char}`}
              char={char}
              onSave={(variant) => data.capture([{ char, variant }])}
            />
            <VariantList
              char={char}
              variants={active.glyphs[char] ?? []}
              onDelete={data.isFallback ? null : (id) => update((p, now) => removeVariant(p, char, id, now))}
            />
          </section>
        </div>
      ) : (
        <CalibrationPanel
          key={target.id}
          profileName={target.name}
          onSave={data.capture}
        />
      )}
    </div>
  );
}

import { FULL_CROP, type Crop } from "../../core/document/crop";
import { createQuestion, type Question } from "../../core/document/document";
import { cropAsset, readImageAsset } from "../../infra/imageAssets";
import { FileButton, IMAGE_OR_PDF } from "../components/FileButton";
import { Slider } from "../components/Slider";
import { useTask } from "../components/useTask";
import { CropBox } from "./CropBox";

interface Props {
  question: Question | null;
  onChange(change: (question: Question | null) => Question | null): void;
}

export function QuestionPanel({ question, onChange }: Props) {
  const { busy, error, run } = useTask("טעינת השאלה נכשלה");
  const crop = (source: Question["source"], next: Crop): void =>
    run(
      () => cropAsset(source, next),
      (image) => onChange((q) => (q?.source === source ? { ...q, crop: next, image } : q)),
    );
  return (
    <section className="panel create-section">
      <div className="section-head">
        <h2>השאלה</h2>
        {question && (
          <>
            <button disabled={busy} onClick={() => crop(question.source, FULL_CROP)}>
              ביטול חיתוך
            </button>
            <button disabled={busy} onClick={() => onChange(() => null)}>
              הסרה
            </button>
          </>
        )}
        <FileButton
          label={busy ? "טוען…" : question ? "החלפה" : "העלאת תמונה או PDF"}
          accept={IMAGE_OR_PDF}
          disabled={busy}
          onFile={(file) => run(() => readImageAsset(file), (source) => onChange(() => createQuestion(source)))}
        />
      </div>
      {error && <p className="notice notice-error">{error}</p>}
      {question ? (
        <>
          <p className="hint">גוררים מלבן על התמונה כדי לחתוך אותה.</p>
          <CropBox image={question.source} crop={question.crop} onCrop={(next) => crop(question.source, next)} />
          <Slider
            label="רוחב בדף"
            min={0.2}
            max={1}
            value={question.width}
            onChange={(width) => onChange((q) => q && { ...q, width })}
          />
        </>
      ) : (
        <p className="hint">השאלה תופיע כתמונה בראש העמוד הראשון. מקובץ PDF נלקח העמוד הראשון.</p>
      )}
    </section>
  );
}

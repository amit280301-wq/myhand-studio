import type { Crop } from "../../core/document/crop";
import type { Screenshot } from "../../core/document/questions";
import { cropAsset } from "../../infra/imageAssets";
import { FileButton, PDF } from "../components/FileButton";
import { useTask } from "../components/useTask";
import { CropBox } from "./CropBox";
import type { HomeworkState } from "./useHomework";

interface Props {
  homework: HomeworkState;
  /** The question that gets the marked part, and its number in the document and how many screenshots it has. */
  target: { number: number; shots: number };
  /** Adds the marked part under the screenshots the question already has. */
  onCrop(image: Screenshot): void;
}

/** The homework PDF: turn to a page and drag around a question. */
export function HomeworkPanel({ homework, target, onCrop }: Props) {
  const { file, number, page, busy, open, turnTo } = homework;
  const cropping = useTask("חיתוך השאלה נכשל");
  const error = homework.error ?? cropping.error;
  const crop = (source: NonNullable<typeof page>, part: Crop): void =>
    cropping.run(
      () => cropAsset(source, part),
      (cropped) => onCrop({ source, crop: part, cropped, sourcePage: number }),
    );
  return (
    <section className="panel create-section" aria-label="קובץ התרגיל">
      <div className="section-head">
        <h2>קובץ התרגיל</h2>
        {file && <bdi className="homework-name">{file.name}</bdi>}
        <FileButton label={busy ? "טוען…" : file ? "קובץ אחר" : "העלאת PDF"} accept={PDF} disabled={busy} onFile={open} />
      </div>
      {error && <p className="notice notice-error">{error}</p>}
      {file ? (
        <>
          <div className="homework-pages">
            <button disabled={number <= 1} onClick={() => turnTo(number - 1)}>
              הקודם
            </button>
            <span aria-live="polite">
              עמוד {number} מתוך {file.pageCount}
            </span>
            <button disabled={number >= file.pageCount} onClick={() => turnTo(number + 1)}>
              הבא
            </button>
            <p className="hint">
              גוררים מלבן סביב השאלה, והוא נוסף ל<strong>שאלה {target.number}</strong>
              {target.shots > 0 ? ` (כצילום ${target.shots + 1}). שאלה שעוברת עמוד: עוברים לעמוד הבא וגוררים שוב.` : ". שאלה שעוברת עמוד: עוברים לעמוד הבא וגוררים שוב."}
            </p>
          </div>
          {page ? (
            <CropBox large image={page} crop={null} onCrop={(part) => crop(page, part)} />
          ) : (
            <p className="hint">טוען עמוד…</p>
          )}
        </>
      ) : (
        <p className="hint">מעלים את התרגיל פעם אחת, וגוזרים ממנו כל שאלה. אפשר גם להדביק צילומי מסך.</p>
      )}
    </section>
  );
}

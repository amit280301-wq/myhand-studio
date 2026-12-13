import { useEffect, useState } from "react";
import { FULL_CROP, type Crop } from "../../core/document/crop";
import { isBlank, questionImage, type Question, type QuestionImage } from "../../core/document/questions";
import { canReadClipboard, pastedImage, readClipboardImage } from "../../infra/clipboard";
import { cropAsset, readImageAsset } from "../../infra/imageAssets";
import { FileButton, IMAGE } from "../components/FileButton";
import { Slider } from "../components/Slider";
import { useAssetUrl } from "../components/useAssetUrl";
import { useTask } from "../components/useTask";
import { AnswerEditor } from "./AnswerEditor";
import { CropBox } from "./CropBox";

interface Props {
  question: Question;
  /** Its place in the document, from 1. */
  number: number;
  count: number;
  /** Pasted pictures and parts of the PDF go to the active card. */
  active: boolean;
  onActivate(): void;
  onChange(change: Partial<Question>): void;
  onMove(by: number): void;
  onRemove(): void;
}

export function QuestionCard({ question, number, count, active, onActivate, onChange, onMove, onRemove }: Props) {
  const { image, answer, widthFrac, startOnNewPage } = question;
  const { busy, error, run } = useTask("טעינת התמונה נכשלה");
  const [cropping, setCropping] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const shown = useAssetUrl(image?.cropped ?? null);

  const setImage = (next: QuestionImage | null): void => {
    setHint(null);
    setCropping(false);
    onChange({ image: next });
  };
  const load = (read: () => Promise<File | null>): void =>
    run(
      async () => {
        const file = await read();
        return file && readImageAsset(file);
      },
      (source) => (source ? setImage(questionImage(source)) : setHint("אין תמונה בלוח. מצלמים את השאלה ומנסים שוב.")),
    );
  const paste = (): void => {
    onActivate();
    if (!canReadClipboard()) return setHint("הדפדפן לא מאפשר הדבקה בכפתור. לוחצים Ctrl+V.");
    load(async () => {
      try {
        return await readClipboardImage();
      } catch {
        throw new Error("אין גישה ללוח. לוחצים Ctrl+V");
      }
    });
  };
  const crop = (current: QuestionImage, part: Crop): void =>
    run(() => cropAsset(current.source, part), (cropped) => onChange({ image: { ...current, crop: part, cropped } }));

  useEffect(() => {
    if (!active) return;
    const onPaste = (event: ClipboardEvent): void => {
      const file = pastedImage(event.clipboardData);
      if (!file) return; // text goes where the cursor is
      event.preventDefault();
      load(() => Promise.resolve(file));
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  return (
    <section
      className="panel question-card"
      aria-label={`שאלה ${number}`}
      aria-current={active || undefined}
      onFocus={onActivate}
      onPointerDown={onActivate}
    >
      <div className="section-head">
        <h2>שאלה {number}</h2>
        <button className="icon" aria-label="העברה למעלה" title="העברה למעלה" disabled={number === 1} onClick={() => onMove(-1)}>↑</button>
        <button className="icon" aria-label="העברה למטה" title="העברה למטה" disabled={number === count} onClick={() => onMove(1)}>↓</button>
        <button
          className="icon"
          aria-label="מחיקת השאלה"
          title="מחיקת השאלה"
          disabled={count === 1 && isBlank(question)}
          onClick={() => (isBlank(question) ? onRemove() : setRemoving(true))}
        >
          ✕
        </button>
      </div>
      {removing && (
        <div className="profile-row" role="alertdialog" aria-label="מחיקת שאלה">
          <span>למחוק את השאלה והתשובה?</span>
          <button className="danger" onClick={() => { setRemoving(false); onRemove(); }}>מחיקה</button>
          <button onClick={() => setRemoving(false)}>ביטול</button>
        </div>
      )}
      {image && cropping ? (
        <CropBox image={image.source} crop={image.crop} onCrop={(part) => crop(image, part)} />
      ) : (
        shown && <img className="question-thumb" src={shown} alt={`צילום שאלה ${number}`} />
      )}
      {(active || !image) && (
        <div className="question-tools">
          <button disabled={busy} onClick={paste}>הדבק צילום מסך (Ctrl+V)</button>
          <FileButton label={busy ? "טוען…" : "תמונה מהמחשב"} accept={IMAGE} disabled={busy} onFile={(file) => load(() => Promise.resolve(file))} />
          {image && (
            <>
              <button aria-pressed={cropping} onClick={() => setCropping(!cropping)}>{cropping ? "סיום חיתוך" : "חיתוך"}</button>
              {cropping && <button disabled={busy} onClick={() => crop(image, FULL_CROP)}>התמונה המלאה</button>}
              <button disabled={busy} onClick={() => setImage(null)}>הסרת התמונה</button>
            </>
          )}
        </div>
      )}
      {hint && <p className="notice">{hint}</p>}
      {error && <p className="notice notice-error">{error}</p>}
      <AnswerEditor text={answer} active={active} onChange={(text) => onChange({ answer: text })} />
      {active && (
        <div className="question-options">
          {image && <Slider label="רוחב התמונה" min={0.2} max={1} value={widthFrac} onChange={(next) => onChange({ widthFrac: next })} />}
          {number > 1 && (
            <label className="check">
              <input type="checkbox" checked={startOnNewPage} onChange={(e) => onChange({ startOnNewPage: e.target.checked })} />
              להתחיל בעמוד חדש
            </label>
          )}
        </div>
      )}
    </section>
  );
}

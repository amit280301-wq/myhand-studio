import { useEffect, useState } from "react";
import { FULL_CROP, type Crop } from "../../core/document/crop";
import { isBlank, screenshot, type Question, type QuestionImage, type Screenshot } from "../../core/document/questions";
import { canReadClipboard, pastedImage, readClipboardImage } from "../../infra/clipboard";
import { cropAsset, readImageAsset } from "../../infra/imageAssets";
import { FileButton, IMAGE } from "../components/FileButton";
import { Slider } from "../components/Slider";
import { useAssetUrl } from "../components/useAssetUrl";
import { useTask } from "../components/useTask";
import { AnswerEditor } from "./AnswerEditor";
import { CropBox } from "./CropBox";

/** What a card can do with the screenshots of its question. */
export interface ImageActions {
  append(added: Screenshot[]): void;
  replace(image: string, next: Screenshot): void;
  remove(image: string): void;
  move(image: string, by: number): void;
}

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
  images: ImageActions;
}

export function QuestionCard({ question, number, count, active, onActivate, onChange, onMove, onRemove, images: actions }: Props) {
  const { images, answer, widthFrac, startOnNewPage } = question;
  const { busy, error, run } = useTask("טעינת התמונה נכשלה");
  const [cropping, setCropping] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  const load = (read: () => Promise<File[]>): void =>
    run(
      async () => {
        const files = await read();
        const sources = [];
        for (const file of files) sources.push(await readImageAsset(file)); // keeps the order of the files
        return sources;
      },
      (sources) => {
        if (sources.length === 0) return setHint("אין תמונה בלוח. מצלמים את השאלה ומנסים שוב.");
        setHint(null);
        actions.append(sources.map(screenshot));
      },
    );
  const paste = (): void => {
    onActivate();
    if (!canReadClipboard()) return setHint("הדפדפן לא מאפשר הדבקה בכפתור. לוחצים Ctrl+V.");
    load(async () => {
      try {
        const file = await readClipboardImage();
        return file ? [file] : [];
      } catch {
        throw new Error("אין גישה ללוח. לוחצים Ctrl+V");
      }
    });
  };
  const crop = (current: QuestionImage, part: Crop): void =>
    run(() => cropAsset(current.source, part), (cropped) => {
      const { id: _, ...rest } = current;
      actions.replace(current.id, { ...rest, crop: part, cropped });
    });

  useEffect(() => {
    if (!active) return;
    const onPaste = (event: ClipboardEvent): void => {
      const file = pastedImage(event.clipboardData);
      if (!file) return; // text goes where the cursor is
      event.preventDefault();
      load(() => Promise.resolve([file]));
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
      {images.length > 0 && (
        <ol className="question-shots" aria-label={`צילומי שאלה ${number}`}>
          {images.map((image, i) => (
            <ShotRow
              key={image.id}
              image={image}
              label={`צילום ${i + 1}${images.length > 1 ? ` מתוך ${images.length}` : ""}`}
              first={i === 0}
              last={i === images.length - 1}
              cropping={cropping === image.id}
              busy={busy}
              onCropping={(on) => setCropping(on ? image.id : null)}
              onCrop={(part) => crop(image, part)}
              onMove={(by) => actions.move(image.id, by)}
              onRemove={() => { if (cropping === image.id) setCropping(null); actions.remove(image.id); }}
            />
          ))}
        </ol>
      )}
      {(active || images.length === 0) && (
        <div className="question-tools">
          <button disabled={busy} onClick={paste}>{images.length > 0 ? "+ " : ""}הדבק צילום מסך (Ctrl+V)</button>
          <FileButton label={busy ? "טוען…" : images.length > 0 ? "+ תמונה מהמחשב" : "תמונה מהמחשב"} accept={IMAGE} multiple disabled={busy} onFiles={(files) => load(() => Promise.resolve(files))} />
        </div>
      )}
      {active && images.length > 0 && <p className="hint">אפשר להוסיף כמה צילומים לאותה שאלה (למשל כשהשאלה עוברת עמוד). הם יופיעו אחד מתחת לשני.</p>}
      {hint && <p className="notice">{hint}</p>}
      {error && <p className="notice notice-error">{error}</p>}
      <AnswerEditor text={answer} active={active} onChange={(text) => onChange({ answer: text })} />
      {active && (
        <div className="question-options">
          {images.length > 0 && <Slider label={images.length > 1 ? "רוחב התמונות" : "רוחב התמונה"} min={0.2} max={1} value={widthFrac} onChange={(next) => onChange({ widthFrac: next })} />}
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

interface ShotProps {
  image: QuestionImage;
  label: string;
  first: boolean;
  last: boolean;
  cropping: boolean;
  busy: boolean;
  onCropping(on: boolean): void;
  onCrop(part: Crop): void;
  onMove(by: number): void;
  onRemove(): void;
}

/** One screenshot of a question, with its own tools. */
function ShotRow({ image, label, first, last, cropping, busy, onCropping, onCrop, onMove, onRemove }: ShotProps) {
  const shown = useAssetUrl(image.cropped);
  return (
    <li className="question-shot">
      <div className="shot-head">
        <span className="shot-label">{label}</span>
        <button className="icon" aria-label={`${label}: למעלה`} title="למעלה" disabled={first} onClick={() => onMove(-1)}>↑</button>
        <button className="icon" aria-label={`${label}: למטה`} title="למטה" disabled={last} onClick={() => onMove(1)}>↓</button>
        <button aria-pressed={cropping} onClick={() => onCropping(!cropping)}>{cropping ? "סיום חיתוך" : "חיתוך"}</button>
        {cropping && <button disabled={busy} onClick={() => onCrop(FULL_CROP)}>התמונה המלאה</button>}
        <button className="icon" aria-label={`${label}: מחיקה`} title="מחיקת הצילום" onClick={onRemove}>✕</button>
      </div>
      {cropping ? (
        <CropBox image={image.source} crop={image.crop} onCrop={onCrop} />
      ) : (
        shown && <img className="question-thumb" src={shown} alt={label} />
      )}
    </li>
  );
}

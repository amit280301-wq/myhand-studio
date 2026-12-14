import { useState, type ChangeEvent } from "react";
import { SHEET_PAGES, pagesForGroups } from "../../core/handwriting/calibration/layout";
import { CHAR_GROUPS, type CharGroupId } from "../../core/handwriting/charset";
import { extractSheet, type ExtractedGlyph } from "../../core/handwriting/extract/extractSheet";
import type { GlyphVariant } from "../../core/handwriting/types";
import type { SheetImage } from "../../infra/sheetFiles";
import { downloadFile } from "../components/download";
import { SheetReview } from "./SheetReview";

interface Props {
  profileName: string;
  onSave(glyphs: { char: string; variant: GlyphVariant }[]): void;
}

/** Lets the browser paint progress before the next stretch of heavy work. */
const nextFrame = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20));

export function CalibrationPanel({ profileName, onSave }: Props) {
  const [groups, setGroups] = useState<readonly CharGroupId[]>(["hebrew", "digits", "punctuation"]);
  const [guides, setGuides] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [found, setFound] = useState<ExtractedGlyph[]>([]);
  const [unknown, setUnknown] = useState<SheetImage[]>([]);

  const toggleGroup = (id: CharGroupId): void =>
    setGroups((current) => (current.includes(id) ? current.filter((g) => g !== id) : [...current, id]));

  const run = async (label: string, work: () => Promise<void>): Promise<void> => {
    setBusy(label);
    setMessage(null);
    try {
      await nextFrame();
      await work();
    } catch (error) {
      setMessage({ text: `הפעולה נכשלה: ${error instanceof Error ? error.message : String(error)}`, isError: true });
    } finally {
      setBusy(null);
    }
  };

  const download = (): Promise<void> =>
    run("מכין את הדפים…", async () => {
      // Loaded on demand: pdf-lib is only needed here.
      const { createCalibrationPdf } = await import("../../core/handwriting/calibration/pdf");
      const bytes = await createCalibrationPdf({ groups, guides, date: new Date() });
      downloadFile("myhand-calibration.pdf", bytes as Uint8Array<ArrayBuffer>, "application/pdf");
    });

  const read = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    if (files.length === 0) return;
    await run("קורא את הקבצים…", async () => {
      const { readSheetFile } = await import("../../infra/sheetFiles");
      let count = 0;
      let unrecognized = 0;
      for (const file of files) {
        for await (const sheet of readSheetFile(file)) {
          setBusy(`מזהה תווים: ${sheet.name}`);
          await nextFrame();
          const result = extractSheet({ ...sheet, idPrefix: crypto.randomUUID() });
          if (result.ok) {
            count += result.glyphs.length;
            setFound((current) => [...current, ...result.glyphs]);
          } else if (result.reason === "unrecognized") {
            unrecognized++;
            setUnknown((current) => [...current, sheet]);
          } else {
            setMessage({ text: `${sheet.name}: הדף הודפס בגרסה ישנה. הורידו דף חדש.`, isError: true });
          }
        }
      }
      if (count + unrecognized === 0) {
        setMessage((current) => current ?? { text: "לא נמצאו תווים כתובים בקבצים.", isError: true });
      }
    });
  };

  const assign = (sheet: SheetImage, assumePage: number): Promise<void> =>
    run(`מזהה תווים: ${sheet.name}`, async () => {
      const result = extractSheet({ ...sheet, assumePage, idPrefix: crypto.randomUUID() });
      if (result.ok) setFound((current) => [...current, ...result.glyphs]);
      setUnknown((current) => current.filter((s) => s !== sheet));
    });

  if (found.length > 0 && !busy && unknown.length === 0) {
    return (
      <SheetReview
        glyphs={found}
        profileName={profileName}
        onCancel={() => setFound([])}
        onSave={(accepted) => {
          onSave(accepted);
          setFound([]);
          setMessage({ text: `${accepted.length} גרסאות נוספו לפרופיל.`, isError: false });
        }}
      />
    );
  }

  return (
    <div className="calibration">
      <section className="panel" id="sheet-download">
        <h2>1. הורדת דף ריק</h2>
        <p>בכל דף יש חמש משבצות לכל תו. אפשר להדפיס, או לפתוח באייפד ולכתוב עם Apple Pencil.</p>
        <fieldset className="checks">
          <legend>אילו תווים לכלול</legend>
          {CHAR_GROUPS.map(({ id, label }) => (
            <label key={id}>
              <input type="checkbox" checked={groups.includes(id)} onChange={() => toggleGroup(id)} />
              {label}
            </label>
          ))}
        </fieldset>
        <label className="check">
          <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} />
          קווי עזר בתוך המשבצות
        </label>
        <button className="primary" disabled={busy !== null || groups.length === 0} onClick={() => void download()}>
          הורדת PDF ({pagesForGroups(groups).length} דפים)
        </button>
      </section>

      <section className="panel" id="sheet-upload">
        <h2>2. העלאת הדף המלא</h2>
        <p>PDF מהאייפד, סריקה או צילום. ארבעת הריבועים השחורים בפינות צריכים להיראות בתמונה.</p>
        <label className={`dropzone${busy ? " is-busy" : ""}`}>
          <input
            type="file"
            accept="application/pdf,.pdf,image/*"
            multiple
            disabled={busy !== null}
            onChange={(e) => void read(e)}
          />
          {busy ?? "בחירת קובץ PDF או תמונה"}
        </label>
        {message && (
          <p className={message.isError ? "notice notice-error" : "notice notice-ok"} role="status">
            {message.text}
          </p>
        )}
        {!busy && unknown.map((sheet, i) => (
          <UnknownSheet
            key={`${sheet.name}-${i}`}
            name={sheet.name}
            onAssign={(page) => void assign(sheet, page)}
            onSkip={() => setUnknown((current) => current.filter((s) => s !== sheet))}
          />
        ))}
      </section>
    </div>
  );
}

interface UnknownProps {
  name: string;
  onAssign(page: number): void;
  onSkip(): void;
}

function UnknownSheet({ name, onAssign, onSkip }: UnknownProps) {
  const [page, setPage] = useState(0);
  return (
    <div className="notice notice-warning">
      <p>
        <bdi>{name}</bdi>: הריבועים בפינות לא זוהו. אם זה דף כיול שממלא את כל התמונה, בחרו איזה דף זה. אחרת דלגו.
      </p>
      <div className="profile-row">
        <select aria-label="איזה דף זה" value={page} onChange={(e) => setPage(Number(e.target.value))}>
          {SHEET_PAGES.map(({ index, group, part, parts }) => (
            <option key={index} value={index}>
              {group.label}
              {parts > 1 ? ` ${part}/${parts}` : ""}
            </option>
          ))}
        </select>
        <button onClick={() => onAssign(page)}>זיהוי לפי הדף הזה</button>
        <button onClick={onSkip}>דילוג</button>
      </div>
    </div>
  );
}

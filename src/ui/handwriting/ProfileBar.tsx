import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { CoverageReport } from "../../core/handwriting/coverage";
import { renameProfile } from "../../core/handwriting/profile";
import { isPureDemo } from "../../core/handwriting/roster";
import { exportProfile, importProfile } from "../../core/handwriting/serialize";
import { downloadFile } from "../components/download";
import type { Profiles } from "./useProfiles";

type Dialog = "create" | "rename" | "delete" | null;

export function ProfileBar({ data, report }: { data: Profiles; report: CoverageReport }) {
  const { active, profiles } = data;
  const [dialog, setDialog] = useState<Dialog>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const { counts, total } = report;

  const importFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    const result = importProfile(await file.text());
    input.value = "";
    setImportError(result.ok ? null : `הקובץ לא נטען: ${result.error}`);
    if (result.ok) data.add(result.profile);
  };

  const submitName = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name")).trim();
    if (!name) return;
    if (dialog === "create") data.create(name);
    else data.update((p, now) => renameProfile(p, name, now));
    setDialog(null);
  };

  return (
    <section className="panel profile-bar">
      <div className="profile-row">
        <label className="field">
          פרופיל
          <select value={active.id} onChange={(e) => { data.select(e.target.value); setDialog(null); }}>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <button onClick={() => setDialog("create")}>חדש</button>
        <button disabled={data.isFallback} onClick={() => setDialog("rename")}>שינוי שם</button>
        <button disabled={data.isFallback} onClick={() => setDialog("delete")}>מחיקה</button>
        <span className="spacer" />
        {!data.hasDemo && <button onClick={data.addDemo}>הוספת כתב לדוגמה</button>}
        <button onClick={() => fileInput.current?.click()}>ייבוא JSON</button>
        <button onClick={() => downloadFile(`${active.name}.myhand.json`, exportProfile(active), "application/json")}>
          ייצוא JSON
        </button>
        <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={(e) => void importFile(e)} />
      </div>

      {(dialog === "create" || dialog === "rename") && (
        <form className="profile-row" onSubmit={submitName}>
          <label className="field">
            {dialog === "create" ? "שם הפרופיל החדש" : "שם חדש"}
            <input name="name" key={dialog} defaultValue={dialog === "rename" ? active.name : ""} autoFocus required maxLength={60} />
          </label>
          <button className="primary">{dialog === "create" ? "יצירה" : "שמירת השם"}</button>
          <button type="button" onClick={() => setDialog(null)}>ביטול</button>
        </form>
      )}
      {dialog === "delete" && (
        <div className="profile-row" role="alertdialog" aria-label="מחיקת פרופיל">
          <span>למחוק את ״{active.name}״ וכל התווים שבו? אי אפשר לבטל.</span>
          <button className="danger" onClick={() => { data.remove(active.id); setDialog(null); }}>מחיקת הפרופיל</button>
          <button onClick={() => setDialog(null)}>ביטול</button>
        </div>
      )}
      {importError && <p className="notice notice-error" role="alert">{importError}</p>}

      <div className="profile-row status-row">
        {isPureDemo(active) && <span className="badge">דמו</span>}
        <span>
          {isPureDemo(active)
            ? "זה לא הכתב שלך. התו הראשון שתוסיפו יפתח פרופיל חדש משלך, והדוגמה תשלים רק את מה שחסר."
            : `${counts.complete} מתוך ${total} תווים מוכנים`}
        </span>
        {counts.missing > 0 && <span className="warning-text">{counts.missing} תווים חסרים בפרופיל וייכתבו בכתב הדוגמה</span>}
      </div>
    </section>
  );
}

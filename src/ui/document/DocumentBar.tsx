import { useState, type FormEvent } from "react";
import { exportWorkspace, importWorkspace, type Workspace } from "../../core/document/workspace";
import { loadWorkspace, replaceWorkspace } from "../../infra/workspaceStore";
import { downloadFile } from "../components/download";
import { FileButton } from "../components/FileButton";
import { useTask } from "../components/useTask";
import type { Library } from "./useLibrary";

type Dialog = { kind: "rename" | "delete" } | { kind: "restore"; workspace: Workspace } | null;

interface Props {
  library: Library;
  /** Everything in storage was replaced and has to be loaded again. */
  onRestored(): void;
}

/** The list of saved documents, and the backup of the whole workspace. */
export function DocumentBar({ library, onRestored }: Props) {
  const { documents, active } = library;
  const [dialog, setDialog] = useState<Dialog>(null);
  const { busy, error, run } = useTask("הפעולה נכשלה");
  const close = (): void => setDialog(null);

  const backUp = (): void =>
    run(async () => {
      await library.flush();
      return exportWorkspace(await loadWorkspace(), new Date().toISOString());
    }, (json) => downloadFile(`myhand-backup-${new Date().toISOString().slice(0, 10)}.json`, json, "application/json"));
  const read = (file: File): void =>
    run(async () => {
      const result = importWorkspace(await file.text());
      if (!result.ok) throw new Error(`הקובץ לא תקין (${result.error})`);
      return result.workspace;
    }, (workspace) => setDialog({ kind: "restore", workspace }));
  const restore = (workspace: Workspace): void =>
    run(async () => {
      // Nothing may be written over the backup afterwards.
      await library.flush();
      await replaceWorkspace(workspace);
    }, onRestored);
  const rename = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name")).trim();
    if (!name) return;
    library.rename(name);
    close();
  };

  return (
    <section className="panel document-bar" aria-label="מסמכים שמורים">
      <div className="profile-row">
        <label className="field">
          מסמך
          <select value={active.id} onChange={(e) => { library.select(e.target.value); close(); }}>
            {documents.map(({ id, name, updatedAt }) => (
              <option key={id} value={id}>
                {name} · {new Date(updatedAt).toLocaleDateString("he-IL")}
              </option>
            ))}
          </select>
        </label>
        <button onClick={() => { library.create(); close(); }}>מסמך חדש</button>
        <button onClick={() => setDialog({ kind: "rename" })}>שינוי שם</button>
        <button onClick={() => { library.duplicate(); close(); }}>שכפול</button>
        <button onClick={() => setDialog({ kind: "delete" })}>מחיקה</button>
        <span className="spacer" />
        <button disabled={busy} title="קובץ אחד עם כל הכתבים, סגנונות העמוד והמסמכים" onClick={backUp}>
          גיבוי הכול
        </button>
        <FileButton label="שחזור מגיבוי" accept=".json,application/json" disabled={busy} onFile={read} />
      </div>
      {dialog?.kind === "rename" && (
        <form className="profile-row" onSubmit={rename}>
          <label className="field">
            שם המסמך
            <input name="name" key={active.id} defaultValue={active.name} autoFocus required maxLength={80} />
          </label>
          <button className="primary">שמירת השם</button>
          <button type="button" onClick={close}>ביטול</button>
        </form>
      )}
      {dialog?.kind === "delete" && (
        <div className="profile-row" role="alertdialog" aria-label="מחיקת מסמך">
          <span>למחוק את ״{active.name}״? אי אפשר לבטל.</span>
          <button className="danger" onClick={() => { library.remove(); close(); }}>מחיקת המסמך</button>
          <button onClick={close}>ביטול</button>
        </div>
      )}
      {dialog?.kind === "restore" && (
        <div className="profile-row" role="alertdialog" aria-label="שחזור מגיבוי">
          <span>
            בגיבוי: {dialog.workspace.documents.length} מסמכים, {dialog.workspace.profiles.length} כתבים,{" "}
            {dialog.workspace.pageStyles.length} סגנונות. הוא יחליף את כל מה ששמור כאן, ואי אפשר לבטל.
          </span>
          <button className="danger" disabled={busy} onClick={() => restore(dialog.workspace)}>החלפה בגיבוי</button>
          <button onClick={close}>ביטול</button>
        </div>
      )}
      {error && <p className="notice notice-error" role="alert">{error}</p>}
    </section>
  );
}

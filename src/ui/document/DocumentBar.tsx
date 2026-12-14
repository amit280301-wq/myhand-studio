import { useState, type FormEvent } from "react";
import type { Library } from "./useLibrary";

type Dialog = "rename" | "delete" | null;

/** The list of saved documents. */
export function DocumentBar({ library }: { library: Library }) {
  const { documents, active } = library;
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = (): void => setDialog(null);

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
        <button onClick={() => setDialog("rename")}>שינוי שם</button>
        <button onClick={() => { library.duplicate(); close(); }}>שכפול</button>
        <button onClick={() => setDialog("delete")}>מחיקה</button>
      </div>
      {dialog === "rename" && (
        <form className="profile-row" onSubmit={rename}>
          <label className="field">
            שם המסמך
            <input name="name" key={active.id} defaultValue={active.name} autoFocus required maxLength={80} />
          </label>
          <button className="primary">שמירת השם</button>
          <button type="button" onClick={close}>ביטול</button>
        </form>
      )}
      {dialog === "delete" && (
        <div className="profile-row" role="alertdialog" aria-label="מחיקת מסמך">
          <span>למחוק את ״{active.name}״? אי אפשר לבטל.</span>
          <button className="danger" onClick={() => { library.remove(); close(); }}>מחיקת המסמך</button>
          <button onClick={close}>ביטול</button>
        </div>
      )}
    </section>
  );
}

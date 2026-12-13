import { useEffect, useState } from "react";
import type { ImageAsset } from "../../core/layout/scene";
import { measurePage, type PageMeasurement } from "../../core/style/measure";
import type { PageStyle, StyleValues } from "../../core/style/pageStyle";
import { readReferencePage } from "../../infra/imageAssets";
import { deleteStyle, loadStyles, saveStyle } from "../../infra/styleStore";
import { FileButton, IMAGE_OR_PDF } from "../components/FileButton";
import { useTask } from "../components/useTask";
import { StyleReview } from "./StyleReview";

interface Reference {
  asset: ImageAsset;
  measurement: PageMeasurement;
}

/** Saved page styles, and learning a new one from a finished page. */
export function StylePanel({ onApply }: { onApply(style: StyleValues): void }) {
  const [styles, setStyles] = useState<PageStyle[]>([]);
  const [selected, setSelected] = useState("");
  const [reference, setReference] = useState<Reference | null>(null);
  const { busy, error, run } = useTask("הפעולה נכשלה");

  useEffect(() => run(loadStyles, setStyles), [run]);

  const measure = (file: File): void =>
    run(async () => {
      const { asset, pixels } = await readReferencePage(file);
      return { asset, measurement: measurePage(pixels) };
    }, setReference);
  const save = (name: string, values: StyleValues): void => {
    const style: PageStyle = { ...values, id: crypto.randomUUID(), name, createdAt: new Date().toISOString() };
    run(() => saveStyle(style), () => {
      setStyles((list) => [...list, style]);
      setSelected(style.id);
      setReference(null);
      onApply(style);
    });
  };
  const remove = (id: string): void =>
    run(() => deleteStyle(id), () => {
      setStyles((list) => list.filter((style) => style.id !== id));
      setSelected("");
    });
  const style = styles.find(({ id }) => id === selected);

  return (
    <section className="panel create-section">
      <div className="section-head">
        <h2>סגנון עמוד</h2>
        <FileButton label={busy ? "רגע…" : "לימוד מדף לדוגמה"} accept={IMAGE_OR_PDF} disabled={busy} onFile={measure} />
      </div>
      {error && <p className="notice notice-error">{error}</p>}
      {reference ? (
        <StyleReview
          // A new page starts with its own values.
          key={reference.asset.data.length}
          image={reference.asset}
          measurement={reference.measurement}
          busy={busy}
          onSave={save}
          onCancel={() => setReference(null)}
        />
      ) : styles.length > 0 ? (
        <div className="style-row">
          <select aria-label="סגנון שמור" value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">בחירת סגנון…</option>
            {styles.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <button disabled={!style} onClick={() => style && onApply(style)}>
            החלה
          </button>
          <button disabled={!style || busy} onClick={() => style && remove(style.id)}>
            מחיקה
          </button>
        </div>
      ) : (
        <p className="hint">מעלים דף פתור, והשוליים, גובה השורה וההזחה נמדדים ממנו לאישורך.</p>
      )}
    </section>
  );
}

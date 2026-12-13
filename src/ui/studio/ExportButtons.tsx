import { createScenePdf } from "../../core/export/scenePdf";
import type { Scene } from "../../core/layout/scene";
import { createScenePngs } from "../../infra/scenePng";
import { downloadFile } from "../components/download";
import { useTask } from "../components/useTask";

const FILE_NAME = "myhand";

export function ExportButtons({ scene }: { scene: Scene }) {
  const { busy, error, run } = useTask("הייצוא נכשל");
  const savePdf = (): void =>
    run(() => createScenePdf(scene), (pdf) => downloadFile(`${FILE_NAME}.pdf`, pdf, "application/pdf"));
  const savePngs = (): void =>
    run(() => createScenePngs(scene), (blobs) =>
      blobs.forEach((blob, i) =>
        downloadFile(blobs.length === 1 ? `${FILE_NAME}.png` : `${FILE_NAME}-${i + 1}.png`, blob, "image/png"),
      ),
    );
  return (
    <div className="export">
      <button className="primary" disabled={busy} onClick={savePdf}>
        ייצוא PDF
      </button>
      <button disabled={busy} onClick={savePngs}>
        ייצוא PNG
      </button>
      {busy && <span className="hint">מייצא…</span>}
      {error && <p className="notice notice-error">{error}</p>}
      {scene.warnings.some(({ kind }) => kind === "missing-glyph") && <p className="hint">תווים חסרים לא יופיעו בקובץ.</p>}
      {scene.warnings.some(({ kind }) => kind === "fallback-glyph") && <p className="hint">חלק מהתווים ייוצאו בכתב הדוגמה.</p>}
    </div>
  );
}

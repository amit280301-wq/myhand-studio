import { useState } from "react";
import { createScenePdf } from "../../core/export/scenePdf";
import type { Scene } from "../../core/layout/scene";
import { createScenePngs } from "../../infra/scenePng";
import { downloadFile } from "../components/download";

const FILE_NAME = "myhand";

export function ExportButtons({ scene }: { scene: Scene }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (task: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(`הייצוא נכשל: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };
  const savePdf = async (): Promise<void> =>
    downloadFile(`${FILE_NAME}.pdf`, await createScenePdf(scene), "application/pdf");
  const savePngs = async (): Promise<void> => {
    const blobs = await createScenePngs(scene);
    blobs.forEach((blob, i) =>
      downloadFile(blobs.length === 1 ? `${FILE_NAME}.png` : `${FILE_NAME}-${i + 1}.png`, blob, "image/png"),
    );
  };

  return (
    <div className="export">
      <button className="primary" disabled={busy} onClick={() => void run(savePdf)}>
        ייצוא PDF
      </button>
      <button disabled={busy} onClick={() => void run(savePngs)}>
        ייצוא PNG
      </button>
      {busy && <span className="hint">מייצא…</span>}
      {error && <p className="notice notice-error">{error}</p>}
      {scene.warnings.length > 0 && <p className="hint">תווים חסרים לא יופיעו בקובץ.</p>}
    </div>
  );
}

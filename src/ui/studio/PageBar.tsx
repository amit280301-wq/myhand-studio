import type { Scene } from "../../core/layout/scene";
import { PageView } from "../document/PageView";

interface Props {
  scene: Scene;
  current: number;
  pageNumbers: boolean;
  onSelect(index: number): void;
  onAddBlank(): void;
  /** Null when nothing in the text is selected. */
  onBreakBefore: (() => void) | null;
  /** Null when the page is not empty. */
  onDeleteEmpty: (() => void) | null;
  onPageNumbers(on: boolean): void;
}

export function PageBar({ scene, current, pageNumbers, onSelect, onAddBlank, onBreakBefore, onDeleteEmpty, onPageNumbers }: Props) {
  const { pages, ink, images } = scene;
  return (
    <section className="panel page-bar" aria-label="עמודים">
      <div className="page-thumbs">
        {pages.map((page, i) => (
          <button key={i} aria-label={`מעבר לעמוד ${i + 1}`} aria-current={i === current ? "page" : undefined} onClick={() => onSelect(i)}>
            <PageView page={page} ink={ink} images={images} label="" />
            <small>{i + 1}</small>
          </button>
        ))}
      </div>
      <div className="page-actions">
        <button onClick={onAddBlank}>+ עמוד ריק בסוף</button>
        <button
          disabled={!onBreakBefore}
          title={onBreakBefore ? "הפסקה שנבחרה תתחיל עמוד חדש" : "קודם בוחרים פריט בטקסט"}
          onClick={() => onBreakBefore?.()}
        >
          מעבר עמוד לפני הבחירה
        </button>
        <button
          disabled={!onDeleteEmpty}
          title={onDeleteEmpty ? undefined : "אפשר למחוק רק עמוד שאין בו כלום"}
          onClick={() => onDeleteEmpty?.()}
        >
          מחיקת עמוד ריק
        </button>
        <label className="check">
          <input type="checkbox" checked={pageNumbers} onChange={(e) => onPageNumbers(e.target.checked)} />
          מספרי עמודים
        </label>
      </div>
    </section>
  );
}

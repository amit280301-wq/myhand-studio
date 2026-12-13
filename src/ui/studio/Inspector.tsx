import type { StudioDocument } from "../../core/document/document";
import { questionWith, type Question } from "../../core/document/questions";
import type { HandwritingProfile } from "../../core/handwriting/types";
import { patchEdit, regenerate, resetEdits, type Edits, type ItemEdit, type LabelMark } from "../../core/layout/edits";
import { isLabel, isWithin, itemKind, selectableLevels, type ItemKind } from "../../core/layout/itemId";
import { highlightOwner, toggleHighlight } from "../../core/layout/marks";
import type { Scene } from "../../core/layout/scene";
import { canSwapVariant, selectionText, swapVariants } from "../../core/layout/selection";
import { NumberField } from "../components/NumberField";
import { Slider } from "../components/Slider";
import { LABEL_MARKS } from "../document/PageSettingsPanel";
import type { Selection } from "./EditablePage";

const KIND_LABELS: Readonly<Record<ItemKind, string>> = {
  image: "תמונת השאלה",
  paragraph: "פסקה",
  word: "מילה",
  math: "נוסחה",
  glyph: "תו",
};
const REWRITE_LABELS: Partial<Record<ItemKind, string>> = {
  paragraph: "כתיבת הפסקה מחדש",
  word: "כתיבת המילה מחדש",
  math: "כתיבת הנוסחה מחדש",
};

interface Props {
  document: StudioDocument;
  scene: Scene;
  profile: HandwritingProfile;
  selection: Selection | null;
  onSelect(selection: Selection): void;
  onEdit(change: (edits: Edits) => Edits): void;
  onQuestion(id: string, change: Partial<Question>): void;
}

/** Shows the selected item and everything that can be done with it. */
export function Inspector({ document, scene, profile, selection, onSelect, onEdit, onQuestion }: Props) {
  const { edits } = document;
  const hasEdits = Object.keys(edits).length > 0;
  const resetAll = hasEdits && <button onClick={() => onEdit(() => ({}))}>איפוס כל העריכות</button>;
  if (!selection) {
    return (
      <section className="inspector" aria-label="עריכת פריט">
        <h2>עריכת פריט</h2>
        <p className="hint">לחיצה על הדף בוחרת מילה, נוסחה או תמונה. לחיצה כפולה בוחרת תו. גוררים כדי להזיז.</p>
        {resetAll}
      </section>
    );
  }

  const { id, leaf } = selection;
  const kind = itemKind(id)!;
  const question = kind === "image" ? questionWith(document, id) : undefined;
  const edit: ItemEdit = edits[id] ?? {};
  const patch = (change: ItemEdit): void => onEdit((current) => patchEdit(current, id, change));
  const rewrite = REWRITE_LABELS[kind];
  return (
    <section className="inspector" aria-label="עריכת פריט" data-selected-id={id}>
      <div className="section-head">
        <h2>{isLabel(id) ? "תווית סעיף" : KIND_LABELS[kind]}</h2>
        {kind !== "image" && (
          <div className="segmented" role="group" aria-label="מה לבחור">
            {selectableLevels(leaf).map((level) => (
              <button key={level} aria-pressed={level === id} onClick={() => onSelect({ id: level, leaf })}>
                {KIND_LABELS[itemKind(level)!]}
              </button>
            ))}
          </div>
        )}
      </div>
      {kind !== "image" && <bdi className="inspector-text">{selectionText(scene, id)}</bdi>}
      <Slider label="גודל הפריט" min={0.25} max={3} value={edit.scale ?? 1} onChange={(scale) => patch({ scale })} />
      <div className="inspector-offset">
        <NumberField label="הזזה ימינה" min={-900} max={900} value={edit.dx ?? 0} onChange={(dx) => patch({ dx })} />
        <NumberField label="הזזה למטה" min={-900} max={900} value={edit.dy ?? 0} onChange={(dy) => patch({ dy })} />
      </div>
      {isLabel(id) && (
        <label className="field">
          סימון הסעיף
          <select
            value={edit.mark ?? ""}
            onChange={(e) => patch({ mark: e.target.value === "" ? undefined : (e.target.value as LabelMark) })}
          >
            <option value="">כמו בכל המסמך</option>
            {LABEL_MARKS.map(([mark, label]) => (
              <option key={mark} value={mark}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      {question && (
        <>
          <label className="field">
            יישור התמונה
            <select value={question.align} onChange={(e) => onQuestion(question.id, { align: e.target.value as Question["align"] })}>
              <option value="center">במרכז</option>
              <option value="right">לימין</option>
              <option value="left">לשמאל</option>
            </select>
          </label>
          <NumberField label="שורות רווח לפני התשובה" min={0} max={10} step={0.1} value={question.gapLines} onChange={(gapLines) => onQuestion(question.id, { gapLines })} />
          <label className="check">
            <input type="checkbox" checked={question.keepWithAnswer} onChange={(e) => onQuestion(question.id, { keepWithAnswer: e.target.checked })} />
            השאלה צמודה לתשובה
          </label>
        </>
      )}
      <div className="inspector-actions">
        {(kind === "glyph" || kind === "word") && (
          <button
            disabled={!canSwapVariant(scene, profile, id)}
            title="צורה אחרת של אותן אותיות, מתוך הכתב שלך"
            onClick={() => onEdit((current) => swapVariants(current, scene, profile, id))}
          >
            החלפת וריאנט
          </button>
        )}
        {rewrite && <button onClick={() => onEdit((current) => regenerate(current, id))}>{rewrite}</button>}
        {kind !== "image" && (
          <button
            className="highlight-button"
            aria-pressed={highlightOwner(edits, id) !== undefined}
            onClick={() => onEdit((current) => toggleHighlight(current, id))}
          >
            מרקר צהוב
          </button>
        )}
        <button
          disabled={!Object.keys(edits).some((key) => isWithin(key, id))}
          onClick={() => onEdit((current) => resetEdits(current, id))}
        >
          איפוס הפריט
        </button>
        {resetAll}
      </div>
    </section>
  );
}

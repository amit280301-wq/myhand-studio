import { useState } from "react";
import { layoutStudioDocument, type StudioDocument } from "../../core/document/document";
import { breakOfEmptyPage, withBlankPage, withBreakBefore, withoutBreak } from "../../core/document/pageBreaks";
import { questionWith, updateQuestion } from "../../core/document/questions";
import { moveItem, type Edits, type ItemEdit } from "../../core/layout/edits";
import { itemKind, questionOf } from "../../core/layout/itemId";
import type { Variation } from "../../core/layout/options";
import { settlePicture } from "../../core/layout/question";
import { selectionBox } from "../../core/layout/selection";
import { Slider } from "../components/Slider";
import { DemoNotice } from "../document/DemoNotice";
import { MissingGlyphs } from "../document/MissingGlyphs";
import { PageSettingsPanel } from "../document/PageSettingsPanel";
import type { UpdateDocument } from "../document/useLibrary";
import { useScene } from "../document/useScene";
import { EditablePage, type Selection } from "./EditablePage";
import { ExportButtons } from "./ExportButtons";
import { Inspector } from "./Inspector";
import { PageBar } from "./PageBar";

const VARIATION_LABELS: readonly (readonly [keyof Variation, string])[] = [
  ["size", "גודל"],
  ["slant", "נטייה"],
  ["baseline", "סטייה מהשורה"],
  ["spacing", "ריווח מילים"],
  ["strokeWidth", "עובי קו"],
  ["ink", "עוצמת דיו"],
];

const START = { page: 0, selection: null, question: null } as const;

interface View {
  documentId: string;
  /** "selection": wherever the selected item is. */
  page: number | "selection";
  selection: Selection | null;
  /** Whose answer is in the text field; null: the one that is selected or on the page. */
  question: string | null;
}

interface Props {
  id: string;
  document: StudioDocument;
  onUpdate: UpdateDocument;
  onOpenHandwriting(): void;
}

export function StudioPage({ id, document, onUpdate, onOpenHandwriting }: Props) {
  const { scene, profile, error } = useScene(document);
  const [stored, setView] = useState<View>({ documentId: id, ...START });
  if (!profile || !scene) return <p className={error ? "notice notice-error" : "notice"}>{error ?? "טוען…"}</p>;

  const view: View = stored.documentId === id ? stored : { documentId: id, ...START };
  const change = (next: Partial<View>): void => setView({ ...view, ...next });
  // The text may have changed since the item was selected.
  const found = view.selection ? scene.pages.findIndex((page) => selectionBox(page, view.selection!.id)) : -1;
  const selection = found >= 0 ? view.selection : null;
  const current = Math.max(0, Math.min(view.page === "selection" ? found : view.page, scene.pages.length - 1));
  const page = scene.pages[current]!;

  const set = (change: Partial<StudioDocument>): void => onUpdate((d) => ({ ...d, ...change }));
  const edit = (change: (edits: Edits) => Edits): void => onUpdate((d) => ({ ...d, edits: change(d.edits) }));
  const move = (item: string, by: ItemEdit): void =>
    onUpdate((d) => {
      const edits = itemKind(item) === "image" ? settlePicture(d.edits, layoutStudioDocument(d, profile), item) : d.edits;
      return { ...d, edits: moveItem(edits, item, by) };
    });
  const { questions } = document;
  const onPage = page.items.map((item) => questionOf(item.id)).find((found) => found !== null);
  const edited =
    questions.find((question) => question.id === view.question) ??
    (selection && questionWith(document, selection.id)) ??
    questions.find((question) => question.id === onPage) ??
    questions[0]!;
  const emptyBreak = breakOfEmptyPage(scene.pages, current);
  return (
    <div className="studio">
      <DemoNotice profile={profile} onOpenHandwriting={onOpenHandwriting} />
      <section className="panel studio-controls">
        <ExportButtons scene={scene} />
        <Inspector
          document={document}
          scene={scene}
          profile={profile}
          selection={selection}
          onSelect={(next) => change({ selection: next, question: null })}
          onEdit={edit}
          onQuestion={(question, next) => onUpdate((d) => updateQuestion(d, question, next))}
        />
        <div className="studio-text">
          {questions.length > 1 ? (
            <select aria-label="התשובה לעריכה" value={edited.id} onChange={(e) => change({ question: e.target.value })}>
              {questions.map((question, i) => (
                <option key={question.id} value={question.id}>
                  התשובה לשאלה {i + 1}
                </option>
              ))}
            </select>
          ) : (
            <span>טקסט</span>
          )}
          <textarea
            dir="rtl"
            aria-label="טקסט התשובה"
            value={edited.answer}
            onChange={(e) => {
              const { value } = e.target;
              change({ selection: null, question: edited.id });
              onUpdate((d) => updateQuestion(d, edited.id, { answer: value }));
            }}
            spellCheck={false}
          />
        </div>
        <MissingGlyphs warnings={scene.warnings} profileName={profile.name} />
        <div className="seed-row">
          <Slider label="זרע אקראי" min={1} max={200} step={1} value={document.seed} format={String} onChange={(seed) => set({ seed })} />
          <button onClick={() => set({ seed: (document.seed % 200) + 1 })}>כתיבה מחדש</button>
        </div>
        <Slider label="שונות כללית" value={document.amount} onChange={(amount) => set({ amount })} />
        <details>
          <summary>שונות לפי תכונה</summary>
          {VARIATION_LABELS.map(([key, label]) => (
            <Slider
              key={key}
              label={label}
              value={document.variation[key]}
              onChange={(value) => onUpdate((d) => ({ ...d, variation: { ...d.variation, [key]: value } }))}
            />
          ))}
        </details>
        <details>
          <summary>הגדרות עמוד</summary>
          <PageSettingsPanel
            page={document.page}
            onChange={(change) => onUpdate((d) => ({ ...d, page: { ...d.page, ...change } }))}
          />
        </details>
      </section>
      <div className="studio-pages">
        <PageBar
          scene={scene}
          current={current}
          pageNumbers={document.page.pageNumbers}
          onSelect={(index) => change({ page: index, question: null })}
          onAddBlank={() => {
            onUpdate(withBlankPage);
            change({ page: scene.pages.length });
          }}
          onBreakBefore={
            !selection
              ? null
              : () => {
                  onUpdate((d) => withBreakBefore(d, selection.id));
                  change({ page: "selection" });
                }
          }
          onDeleteEmpty={
            emptyBreak === null
              ? null
              : () => {
                  onUpdate((d) => withoutBreak(d, emptyBreak));
                  change({ page: Math.max(0, current - 1) });
                }
          }
          onPageNumbers={(pageNumbers) => onUpdate((d) => ({ ...d, page: { ...d.page, pageNumbers } }))}
        />
        <figure>
          <EditablePage
            page={page}
            ink={scene.ink}
            images={scene.images}
            label={`עמוד ${current + 1}`}
            selection={selection}
            onSelect={(next) => change({ page: current, selection: next, question: null })}
            onMove={move}
          />
          <figcaption>
            עמוד {current + 1} מתוך {scene.pages.length}
          </figcaption>
        </figure>
      </div>
    </div>
  );
}

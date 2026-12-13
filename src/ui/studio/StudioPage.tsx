import { useState } from "react";
import { documentOptions, type StudioDocument } from "../../core/document/document";
import { addBlankPage, breakBefore, breakOfEmptyPage, removeBreak } from "../../core/document/pageBreaks";
import { withText } from "../../core/document/rebase";
import { moveItem, type Edits, type ItemEdit } from "../../core/layout/edits";
import { QUESTION_ID } from "../../core/layout/itemId";
import { DEFAULT_OPTIONS, type Variation } from "../../core/layout/options";
import { settleQuestion } from "../../core/layout/question";
import { selectionBox } from "../../core/layout/selection";
import { Slider } from "../components/Slider";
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

interface View {
  documentId: string;
  /** "selection": wherever the selected item is. */
  page: number | "selection";
  selection: Selection | null;
}

interface Props {
  id: string;
  document: StudioDocument;
  onUpdate: UpdateDocument;
}

export function StudioPage({ id, document, onUpdate }: Props) {
  const { scene, profile, error } = useScene(document);
  const [stored, setView] = useState<View>({ documentId: id, page: 0, selection: null });
  if (!profile || !scene) return <p className={error ? "notice notice-error" : "notice"}>{error ?? "טוען…"}</p>;

  const view: View = stored.documentId === id ? stored : { documentId: id, page: 0, selection: null };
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
      const edits = item === QUESTION_ID ? settleQuestion({ ...DEFAULT_OPTIONS, ...documentOptions(d) }) : d.edits;
      return { ...d, edits: moveItem(edits, item, by) };
    });
  const setText = (change: (text: string) => string): void => onUpdate((d) => withText(d, change(d.text)));
  const block = /^b(\d+)/.exec(selection?.id ?? "")?.[1];
  const emptyBreak = breakOfEmptyPage(scene.pages, current);
  return (
    <div className="studio">
      <section className="panel studio-controls">
        <ExportButtons scene={scene} />
        <Inspector
          document={document}
          scene={scene}
          profile={profile}
          selection={selection}
          onSelect={(next) => change({ selection: next })}
          onEdit={edit}
          onQuestion={(next) => onUpdate((d) => ({ ...d, question: d.question && { ...d.question, ...next } }))}
        />
        <label className="studio-text">
          <span>טקסט</span>
          <textarea
            dir="rtl"
            value={document.text}
            onChange={(e) => {
              change({ selection: null });
              const { value } = e.target;
              setText(() => value);
            }}
            spellCheck={false}
          />
        </label>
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
          onSelect={(index) => change({ page: index })}
          onAddBlank={() => {
            setText(addBlankPage);
            change({ page: scene.pages.length });
          }}
          onBreakBefore={
            block === undefined
              ? null
              : () => {
                  setText((text) => breakBefore(text, Number(block)));
                  change({ page: "selection" });
                }
          }
          onDeleteEmpty={
            emptyBreak === null
              ? null
              : () => {
                  setText((text) => removeBreak(text, emptyBreak));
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
            onSelect={(next) => change({ page: current, selection: next })}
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

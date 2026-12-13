import { useRef } from "react";
import { PAGE_BREAK, nextSectionLabel, type SectionStyle } from "../../core/layout/blocks";
import { STOCHASTIC_SAMPLE } from "../document/sampleText";

interface Props {
  text: string;
  onChange(text: string): void;
}

export function AnswerEditor({ text, onChange }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);

  /** Starts a new line at the cursor with what `write` makes of the text before it. */
  const insertLine = (write: (before: string) => string | null): void => {
    const element = area.current;
    if (!element) return;
    const before = element.value.slice(0, element.selectionStart);
    const line = write(before);
    if (line === null) return;
    const breaks = before === "" || before.endsWith("\n") ? "" : "\n";
    element.focus();
    // Deprecated, but the only way to insert text that Ctrl+Z can undo.
    document.execCommand("insertText", false, `${breaks}${line}`);
  };
  const addSection = (style: SectionStyle): void =>
    insertLine((before) => {
      const label = nextSectionLabel(before, style);
      return label && `${label} `;
    });

  const loadSample = (): void => {
    const element = area.current;
    if (!element) return;
    element.focus();
    element.select();
    // As above: Ctrl+Z brings the previous text back.
    document.execCommand("insertText", false, STOCHASTIC_SAMPLE);
    element.setSelectionRange(0, 0);
    element.scrollTop = 0;
  };

  return (
    <section className="panel create-section">
      <div className="section-head">
        <h2>התשובה</h2>
        <button onClick={() => addSection("hebrew")}>+ סעיף א, ב, ג</button>
        <button onClick={() => addSection("number")}>+ סעיף 1, 2, 3</button>
        <button title={`מוסיף שורה עם ${PAGE_BREAK}`} onClick={() => insertLine(() => `${PAGE_BREAK}\n`)}>
          + מעבר עמוד
        </button>
        <button title="מחליף את הטקסט. Ctrl+Z מחזיר אותו." onClick={loadSample}>
          דוגמה: מודלים סטוכסטיים
        </button>
      </div>
      <textarea
        ref={area}
        className="answer"
        dir="rtl"
        aria-label="התשובה"
        value={text}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
      />
      <p className="hint">שורה שמתחילה ב-"א." או ב-"1." היא סעיף. שורה ריקה יוצרת רווח. נוסחאות LaTeX: <bdi dir="ltr">$...$</bdi> בתוך השורה, <bdi dir="ltr">$$...$$</bdi> בשורה נפרדת. <bdi dir="ltr">{PAGE_BREAK}</bdi> בשורה משלו מתחיל עמוד.</p>
    </section>
  );
}

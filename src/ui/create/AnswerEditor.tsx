import { useRef } from "react";
import { nextSectionLabel, type SectionStyle } from "../../core/layout/blocks";
import { STOCHASTIC_SAMPLE } from "../document/sampleText";

interface Props {
  text: string;
  onChange(text: string): void;
}

export function AnswerEditor({ text, onChange }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);

  const addSection = (style: SectionStyle): void => {
    const element = area.current;
    if (!element) return;
    const before = element.value.slice(0, element.selectionStart);
    const label = nextSectionLabel(before, style);
    if (!label) return;
    const breaks = before === "" || before.endsWith("\n") ? "" : "\n";
    element.focus();
    // Deprecated, but the only way to insert text that Ctrl+Z can undo.
    document.execCommand("insertText", false, `${breaks}${label} `);
  };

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
      <p className="hint">שורה שמתחילה ב-"א." או ב-"1." היא סעיף. שורה ריקה יוצרת רווח. נוסחאות LaTeX: <bdi dir="ltr">$...$</bdi> בתוך השורה, <bdi dir="ltr">$$...$$</bdi> בשורה נפרדת.</p>
    </section>
  );
}

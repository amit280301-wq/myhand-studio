import { useRef } from "react";
import { PAGE_BREAK, nextSectionLabel, type SectionStyle } from "../../core/layout/blocks";
import { AiPromptButton } from "../AiPromptPanel";
import { STOCHASTIC_SAMPLE } from "../document/sampleText";

interface Props {
  text: string;
  /** The buttons are only shown for the question that is being worked on. */
  active: boolean;
  onChange(text: string): void;
}

export function AnswerEditor({ text, active, onChange }: Props) {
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
    document.execCommand("insertText", false, STOCHASTIC_SAMPLE);
    element.setSelectionRange(0, 0);
    element.scrollTop = 0;
  };

  return (
    <div className="answer-editor">
      <textarea
        ref={area}
        className={active ? "answer" : "answer answer-small"}
        dir="rtl"
        aria-label="התשובה"
        placeholder="התשובה: עברית, אנגלית ונוסחאות $...$"
        value={text}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
      />
      {active && (
        <div className="answer-tools">
          <button onClick={() => addSection("hebrew")}>+ סעיף א, ב, ג</button>
          <button onClick={() => addSection("number")}>+ סעיף 1, 2, 3</button>
          <button title={`מוסיף שורה עם ${PAGE_BREAK}`} onClick={() => insertLine(() => `${PAGE_BREAK}\n`)}>
            + מעבר עמוד
          </button>
          {text.trim() === "" && <button onClick={loadSample}>דוגמה: מודלים סטוכסטיים</button>}
          <AiPromptButton className="link" />
        </div>
      )}
    </div>
  );
}

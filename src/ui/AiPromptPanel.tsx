import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { copyText } from "../infra/clipboard";
import { AI_PROMPT, splitLatex } from "./aiPrompt";

const PARTS = splitLatex(AI_PROMPT);

function AiPromptPanel({ onClose }: { onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  /** Selecting text may end outside the panel, so a click outside also has to start there. */
  const pressedOutside = useRef(false);
  const [result, setResult] = useState<"copied" | "failed" | null>(null);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    copyButton.current?.focus();
  }, []);
  useEffect(() => {
    if (result !== "copied") return;
    const timer = setTimeout(() => setResult(null), 2000);
    return () => clearTimeout(timer);
  }, [result]);

  const close = (): void => dialog.current?.close();
  const copy = (): void => {
    if (dialog.current) copyText(AI_PROMPT, dialog.current).then(() => setResult("copied"), () => setResult("failed"));
  };

  // In the body, so that the styles of the place with the button do not apply.
  return createPortal(
    <dialog
      ref={dialog}
      className="ai-prompt"
      role="dialog"
      dir="rtl"
      tabIndex={-1}
      aria-labelledby="ai-prompt-title"
      onClose={onClose}
      // The page has its own shortcuts: Esc clears the drawing pad.
      onKeyDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => { pressedOutside.current = event.target === event.currentTarget; }}
      onClick={(event) => { if (pressedOutside.current && event.target === event.currentTarget) close(); }}
    >
      <div className="ai-prompt-body">
        <h2 id="ai-prompt-title">פרומפט ל-AI</h2>
        <p>הדביקו את הפרומפט בצ'אט של ChatGPT / Claude / Gemini לפני השאלה, ואז העתיקו את התשובה לכאן.</p>
        <pre className="ai-prompt-text" tabIndex={0} aria-label="הפרומפט">
          {PARTS.map((part, i) => (i % 2 ? <bdi key={i} dir="ltr">{part}</bdi> : part))}
        </pre>
        <p className="hint">טיפ: שמרו אותו פעם אחת בהוראות של ChatGPT Project / Claude Project, וכל שאלה חדשה תחזור מוכנה להדבקה.</p>
        <div className="profile-row">
          <button ref={copyButton} className="primary" onClick={copy}>העתק</button>
          <span role="status">{result === "copied" ? "הועתק!" : result === "failed" && "ההעתקה נכשלה. סמנו את הטקסט והעתיקו ידנית."}</span>
          <span className="spacer" />
          <button onClick={close}>סגירה</button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

/** Opens the prompt. */
export function AiPromptButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={className} aria-haspopup="dialog" onClick={() => setOpen(true)}>פרומפט ל-AI</button>
      {open && <AiPromptPanel onClose={() => setOpen(false)} />}
    </>
  );
}

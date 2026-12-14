import { useEffect, useRef } from "react";
import type { EditActions } from "./editActions";
import { historyKey, shouldHandleDeleteKey, shouldHandleEscapeKey, shouldHandleHighlightKey, type KeyPress } from "./keys";

function actionOf(event: KeyPress, actions: EditActions): (() => void) | null {
  const step = historyKey(event);
  if (step) return step === "undo" ? actions.onUndo : actions.onRedo;
  if (shouldHandleDeleteKey(event)) return actions.onDelete;
  if (shouldHandleHighlightKey(event)) return actions.onHighlight;
  return shouldHandleEscapeKey(event) ? actions.onDeselect : null;
}

/** Undo, redo, the marker and deleting, and the keys for them wherever the focus is. */
export function EditBar({ actions }: { actions: EditActions }) {
  const { onUndo, onRedo, onDelete, onHighlight, highlighted } = actions;
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      // The page stays mounted behind the welcome page.
      if (event.defaultPrevented || !bar.current?.offsetParent) return;
      const action = actionOf(event, actions);
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [actions]);
  return (
    <div className="edit-bar" ref={bar}>
      <button disabled={!onUndo} title="Ctrl+Z" onClick={() => onUndo?.()}>
        ↶ בטל
      </button>
      <button disabled={!onRedo} title="Ctrl+Shift+Z / Ctrl+Y" onClick={() => onRedo?.()}>
        ↷ חזור
      </button>
      <button className="highlight-button" disabled={!onHighlight} aria-pressed={highlighted} title="H" onClick={() => onHighlight?.()}>
        מרקר צהוב
      </button>
      <button disabled={!onDelete} title="Backspace / Delete" onClick={() => onDelete?.()}>
        מחיקה
      </button>
      <p className="hint">
        לחצו על מילה: <kbd>Backspace</kbd> למחיקה, <kbd>H</kbd> למרקר צהוב
      </p>
    </div>
  );
}

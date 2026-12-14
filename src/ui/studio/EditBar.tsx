import { useEffect, useRef } from "react";
import { historyKey, shouldHandleDeleteKey } from "./keys";

interface Props {
  /** Null when there is nothing to undo. */
  onUndo: (() => void) | null;
  onRedo: (() => void) | null;
  /** Null when nothing that can be deleted is selected. */
  onDelete: (() => void) | null;
}

/** Undo and redo, and the keys for them and for deleting, wherever the focus is. */
export function EditBar({ onUndo, onRedo, onDelete }: Props) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      // The studio stays mounted behind the welcome page.
      if (event.defaultPrevented || !bar.current?.offsetParent) return;
      const step = historyKey(event);
      const action = step === "undo" ? onUndo : step === "redo" ? onRedo : shouldHandleDeleteKey(event) ? onDelete : null;
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onUndo, onRedo, onDelete]);
  return (
    <div className="edit-bar" ref={bar}>
      <button disabled={!onUndo} title="Ctrl+Z" onClick={() => onUndo?.()}>
        ↶ בטל
      </button>
      <button disabled={!onRedo} title="Ctrl+Shift+Z / Ctrl+Y" onClick={() => onRedo?.()}>
        ↷ חזור
      </button>
      <p className="hint">
        לחצו על מילה ואז <kbd>Backspace</kbd> למחיקה, <kbd>Ctrl+Z</kbd> לביטול
      </p>
    </div>
  );
}

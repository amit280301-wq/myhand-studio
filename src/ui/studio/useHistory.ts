import { useRef, useState } from "react";
import type { StudioDocument } from "../../core/document/document";
import { EMPTY_HISTORY, record, redo, undo, type History, type Step } from "../../core/document/history";
import type { UpdateDocument } from "../document/useLibrary";

interface Stored {
  documentId: string;
  history: History<StudioDocument>;
}

export interface DocumentHistory {
  /** Changes with the same tag in quick succession are undone together. */
  update(change: (document: StudioDocument) => StudioDocument, tag?: string): void;
  undo: (() => void) | null;
  redo: (() => void) | null;
}

/** Undo and redo for the open document, shared by the tabs that edit it. */
export function useHistory(documentId: string, onUpdate: UpdateDocument): DocumentHistory {
  const [shown, setShown] = useState<Stored>({ documentId, history: EMPTY_HISTORY });
  // Always the newest, as several changes can come before the next render.
  const latest = useRef(shown);
  // A picture may finish loading after another document was opened.
  const open = useRef(documentId);
  open.current = documentId;
  const of = (stored: Stored): History<StudioDocument> => (stored.documentId === open.current ? stored.history : EMPTY_HISTORY);
  const store = (history: History<StudioDocument>): void => {
    latest.current = { documentId: open.current, history };
    setShown(latest.current);
  };
  const go = (step: (history: History<StudioDocument>, current: StudioDocument) => Step<StudioDocument> | null): void =>
    onUpdate((current) => {
      const result = step(of(latest.current), current);
      if (!result) return current;
      store(result.history);
      return result.value;
    });
  const { past, future } = of(shown);
  return {
    update: (change, tag) =>
      onUpdate((before) => {
        const after = change(before);
        if (after !== before) store(record(of(latest.current), before, tag ?? null, Date.now()));
        return after;
      }),
    undo: past.length > 0 ? () => go(undo) : null,
    redo: future.length > 0 ? () => go(redo) : null,
  };
}

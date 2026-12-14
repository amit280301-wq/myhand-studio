import { deleteItem } from "../../core/document/deleteItem";
import type { StudioDocument } from "../../core/document/document";
import { itemKind } from "../../core/layout/itemId";
import { highlightOwner, toggleHighlight } from "../../core/layout/marks";
import type { DocumentHistory } from "./useHistory";

/** What the edit bar and its keys do; null when it is not possible now. */
export interface EditActions {
  onUndo: (() => void) | null;
  onRedo: (() => void) | null;
  onDelete: (() => void) | null;
  onHighlight: (() => void) | null;
  onDeselect: (() => void) | null;
  /** Whether the selected item is marked. */
  highlighted: boolean;
}

export function editActions(document: StudioDocument, history: DocumentHistory, selected: string | null, deselect: () => void): EditActions {
  /** Undo, redo and deleting can give the selected id to another item. */
  const deselected = (action: (() => void) | null): (() => void) | null =>
    action && (() => {
      deselect();
      action();
    });
  const [onUndo, onRedo] = [deselected(history.undo), deselected(history.redo)];
  if (selected === null) return { onUndo, onRedo, onDelete: null, onHighlight: null, onDeselect: null, highlighted: false };
  return {
    onUndo,
    onRedo,
    onDelete: deleteItem(document, selected) === document ? null : deselected(() => history.update((d) => deleteItem(d, selected))),
    onHighlight: itemKind(selected) === "image" ? null : () => history.update((d) => ({ ...d, edits: toggleHighlight(d.edits, selected) })),
    onDeselect: deselect,
    highlighted: highlightOwner(document.edits, selected) !== undefined,
  };
}

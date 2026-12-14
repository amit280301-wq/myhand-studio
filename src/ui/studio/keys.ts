/** The part of a KeyboardEvent that decides what a key does. */
export interface KeyPress {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
  target?: unknown;
}

interface Target {
  tagName?: string;
  type?: string;
  isContentEditable?: boolean;
}

const targetOf = ({ target }: KeyPress): Target => (target ?? {}) as Target;
const tagOf = (target: Target): string => target.tagName?.toLowerCase() ?? "";

/** Inputs without text, where the browser has nothing to undo. */
const TEXTLESS = /^(?:range|checkbox|radio|button|color|file)$/;

function isTextField(target: Target): boolean {
  const tag = tagOf(target);
  return target.isContentEditable === true || tag === "textarea" || (tag === "input" && !TEXTLESS.test(target.type ?? "text"));
}

/** On a Hebrew keyboard the key of "z" is "ז", so then the place of the key counts. */
const letterOf = ({ key, code }: KeyPress): string | undefined => (/^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : code);

/** Whether a key press is meant for the selected item, and not for a form field or the browser. */
function isForSelection(event: KeyPress): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  const target = targetOf(event);
  return !target.isContentEditable && !/^(?:input|textarea|select)$/.test(tagOf(target));
}

export const shouldHandleDeleteKey = (event: KeyPress): boolean =>
  (event.key === "Backspace" || event.key === "Delete") && isForSelection(event);

/** H puts the marker on and takes it off; holding the key down does so only once. */
export const shouldHandleHighlightKey = (event: KeyPress): boolean =>
  letterOf(event) === "KeyH" && !event.repeat && isForSelection(event);

export const shouldHandleEscapeKey = (event: KeyPress): boolean => event.key === "Escape" && isForSelection(event);

/** What Ctrl or Cmd with Z or Y asks for, outside text fields, which have their own undo. */
export function historyKey(event: KeyPress): "undo" | "redo" | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || isTextField(targetOf(event))) return null;
  const letter = letterOf(event);
  if (letter === "KeyZ") return event.shiftKey ? "redo" : "undo";
  return letter === "KeyY" && !event.shiftKey ? "redo" : null;
}

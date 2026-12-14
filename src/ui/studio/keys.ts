/** The part of a KeyboardEvent that decides what a key does. */
export interface KeyPress {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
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

/** Whether a key press deletes the selected item, and not something in a form field. */
export function shouldHandleDeleteKey(event: KeyPress): boolean {
  if (event.key !== "Backspace" && event.key !== "Delete") return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  const target = targetOf(event);
  return !target.isContentEditable && !/^(?:input|textarea|select)$/.test(tagOf(target));
}

/** What Ctrl or Cmd with Z or Y asks for, outside text fields, which have their own undo. */
export function historyKey(event: KeyPress): "undo" | "redo" | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || isTextField(targetOf(event))) return null;
  // On a Hebrew keyboard the key is "ז", so the place of the key counts.
  const letter = /^[a-z]$/i.test(event.key) ? event.key.toLowerCase() : event.code;
  if (letter === "z" || letter === "KeyZ") return event.shiftKey ? "redo" : "undo";
  return (letter === "y" || letter === "KeyY") && !event.shiftKey ? "redo" : null;
}

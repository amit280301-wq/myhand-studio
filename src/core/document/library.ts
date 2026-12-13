import type { StudioDocument } from "./document";

/** A document in the list of saved documents. */
export interface SavedDocument {
  id: string;
  name: string;
  /** ISO 8601. */
  createdAt: string;
  updatedAt: string;
  document: StudioDocument;
}

export const saveNew = (id: string, name: string, document: StudioDocument, now: string): SavedDocument => ({
  id,
  name,
  createdAt: now,
  updatedAt: now,
  document,
});

/** `name`, or else `name 2`, `name 3`, ... */
export function freeName(name: string, taken: readonly string[]): string {
  if (!taken.includes(name)) return name;
  let n = 2;
  while (taken.includes(`${name} ${n}`)) n++;
  return `${name} ${n}`;
}

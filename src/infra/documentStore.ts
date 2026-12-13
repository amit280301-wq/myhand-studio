import { withDefaults, type StudioDocument } from "../core/document/document";
import { db } from "./db";

/** There is one document; the key leaves room for more. */
const KEY = "current";

export async function loadDocument(): Promise<StudioDocument | null> {
  const stored = await (await db()).get("documents", KEY);
  return stored ? withDefaults(stored) : null;
}

export async function saveDocument(document: StudioDocument): Promise<void> {
  await (await db()).put("documents", document, KEY);
}

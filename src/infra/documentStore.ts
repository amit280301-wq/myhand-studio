import { withDefaults } from "../core/document/document";
import type { SavedDocument } from "../core/document/library";
import { db } from "./db";

export const ACTIVE_KEY = "activeDocumentId";

/** Oldest first. */
export async function loadDocuments(): Promise<{ documents: SavedDocument[]; activeId: string | undefined }> {
  const database = await db();
  const [stored, activeId] = await Promise.all([database.getAll("savedDocuments"), database.get("settings", ACTIVE_KEY)]);
  const documents = stored.map((saved) => ({ ...saved, document: withDefaults(saved.document) }));
  return { documents: documents.sort((a, b) => a.createdAt.localeCompare(b.createdAt)), activeId };
}

export async function saveDocument(saved: SavedDocument): Promise<void> {
  await (await db()).put("savedDocuments", saved);
}

export async function deleteDocument(id: string): Promise<void> {
  await (await db()).delete("savedDocuments", id);
}

export async function saveActiveDocument(id: string): Promise<void> {
  await (await db()).put("settings", id, ACTIVE_KEY);
}

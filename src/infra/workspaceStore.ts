import type { Workspace } from "../core/document/workspace";
import { db } from "./db";
import { ACTIVE_KEY as ACTIVE_DOCUMENT, loadDocuments } from "./documentStore";
import { ACTIVE_KEY as ACTIVE_PROFILE, loadProfiles } from "./profileStore";
import { loadStyles } from "./styleStore";

export async function loadWorkspace(): Promise<Workspace> {
  const [{ profiles, activeId }, pageStyles, saved] = await Promise.all([loadProfiles(), loadStyles(), loadDocuments()]);
  return {
    profiles,
    activeProfileId: activeId ?? null,
    pageStyles,
    documents: saved.documents,
    activeDocumentId: saved.activeId ?? null,
  };
}

/** Puts the backup in place of everything that is stored: all of it or, if something fails, nothing. */
export async function replaceWorkspace(workspace: Workspace): Promise<void> {
  const { profiles, pageStyles, documents, activeProfileId, activeDocumentId } = workspace;
  const transaction = (await db()).transaction(["profiles", "pageStyles", "savedDocuments", "settings"], "readwrite");
  const profileStore = transaction.objectStore("profiles");
  const styleStore = transaction.objectStore("pageStyles");
  const documentStore = transaction.objectStore("savedDocuments");
  const settings = transaction.objectStore("settings");
  await Promise.all([
    profileStore.clear(),
    styleStore.clear(),
    documentStore.clear(),
    settings.clear(),
    ...profiles.map((profile) => profileStore.put(profile)),
    ...pageStyles.map((style) => styleStore.put(style)),
    ...documents.map((saved) => documentStore.put(saved)),
    ...(activeProfileId ? [settings.put(activeProfileId, ACTIVE_PROFILE)] : []),
    ...(activeDocumentId ? [settings.put(activeDocumentId, ACTIVE_DOCUMENT)] : []),
    transaction.done,
  ]);
}

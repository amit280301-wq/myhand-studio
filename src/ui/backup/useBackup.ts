import { useState } from "react";
import { readImportFile } from "../../core/document/importFile";
import { exportWorkspace, isUntouched, type Workspace } from "../../core/document/workspace";
import { addStoredProfile } from "../../infra/profileStore";
import { loadWorkspace, replaceWorkspace } from "../../infra/workspaceStore";
import { downloadFile } from "../components/download";
import { useTask } from "../components/useTask";
import type { Library } from "../document/useLibrary";

const INVALID = {
  "not-json": "הקובץ אינו קובץ JSON תקין. בחרו קובץ פרופיל או גיבוי שיוצא מ-MyHand.",
  "unknown-format": "זה לא קובץ פרופיל או גיבוי של MyHand.",
  damaged: "הקובץ פגום או מגרסה שאינה נתמכת",
} as const;

export interface Backup {
  busy: boolean;
  error: string | null;
  /** A backup that waits for the user's consent, because it replaces their own work. */
  pending: Workspace | null;
  exportAll(): void;
  /** Takes a full backup or a single profile. */
  importFile(file: File): void;
  confirm(): void;
  /** Drops the waiting backup and the error. */
  dismiss(): void;
}

/** Backup of everything in this browser, and reading it back. After `onImported`, all has to be loaded again. */
export function useBackup(library: Library | null, onImported: (message: string) => void): Backup {
  const { busy, error, clearError, run } = useTask("הפעולה נכשלה");
  const [pending, setPending] = useState<Workspace | null>(null);

  const restore = async (workspace: Workspace): Promise<string> => {
    // Nothing may be written over the backup afterwards.
    await library?.flush();
    await replaceWorkspace(workspace);
    return `הגיבוי שוחזר (כתבים: ${workspace.profiles.length}, מסמכים: ${workspace.documents.length}). אפשר להתחיל לכתוב.`;
  };

  return {
    busy: busy || !library,
    error,
    pending,
    exportAll: () =>
      run(async () => {
        await library?.flush();
        return exportWorkspace(await loadWorkspace(), new Date().toISOString());
      }, (json) => downloadFile(`myhand-backup-${new Date().toISOString().slice(0, 10)}.json`, json, "application/json")),
    importFile: (file) => {
      setPending(null);
      run(async () => {
        const read = readImportFile(await file.text());
        if (read.kind === "invalid") throw new Error(read.reason === "damaged" ? `${INVALID.damaged} (${read.detail})` : INVALID[read.reason]);
        await library?.flush();
        if (read.kind === "workspace") return isUntouched(await loadWorkspace()) ? restore(read.workspace) : read.workspace;
        await addStoredProfile(read.profile);
        return `הפרופיל ״${read.profile.name}״ נטען. אפשר להתחיל לכתוב.`;
      }, (result) => (typeof result === "string" ? onImported(result) : setPending(result)));
    },
    confirm: () => pending && run(() => restore(pending), onImported),
    dismiss: () => {
      setPending(null);
      clearError();
    },
  };
}

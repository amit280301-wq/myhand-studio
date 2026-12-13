import { useCallback, useEffect, useRef, useState } from "react";
import { createDocument, type StudioDocument } from "../../core/document/document";
import { loadDocument, saveDocument } from "../../infra/documentStore";
import { SAMPLE_TEXT } from "./sampleText";

const SAVE_DELAY = 400;

export type UpdateDocument = (change: (document: StudioDocument) => StudioDocument) => void;

/** The document in memory, mirrored to IndexedDB shortly after each change. */
export function useDocument(): { document: StudioDocument | null; update: UpdateDocument; error: string | null } {
  const [document, setDocument] = useState<StudioDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef<StudioDocument | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadDocument()
      .catch((e: unknown) => {
        if (!cancelled) setError(`טעינת המסמך נכשלה: ${String(e)}`);
        return null;
      })
      .then((stored) => {
        if (cancelled) return;
        loaded.current = stored ?? createDocument(SAMPLE_TEXT);
        setDocument(loaded.current);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!document || document === loaded.current) return;
    let saved = false;
    const save = (): void => {
      if (saved) return;
      saved = true;
      saveDocument(document).then(
        () => setError(null),
        (e: unknown) => setError(`שמירת המסמך נכשלה: ${String(e)}`),
      );
    };
    const timer = setTimeout(save, SAVE_DELAY);
    // Closing the tab right after typing must not lose the last words.
    window.addEventListener("pagehide", save);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", save);
    };
  }, [document]);

  const update = useCallback<UpdateDocument>((change) => setDocument((current) => current && change(current)), []);
  return { document, update, error };
}

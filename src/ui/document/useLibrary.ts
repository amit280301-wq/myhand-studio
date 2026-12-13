import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createDocument, type StudioDocument } from "../../core/document/document";
import { freeName, saveNew, type SavedDocument } from "../../core/document/library";
import * as store from "../../infra/documentStore";
import { SAMPLE_TEXT } from "./sampleText";

const SAVE_DELAY = 400;
/** Fixed, so creating the first document twice cannot produce two of them. */
const FIRST_ID = "first";
const NEW_NAME = "מסמך חדש";

export type UpdateDocument = (change: (document: StudioDocument) => StudioDocument) => void;

interface State {
  documents: readonly SavedDocument[];
  activeId: string;
}

export interface Library extends State {
  active: SavedDocument;
  update: UpdateDocument;
  select(id: string): void;
  create(): void;
  rename(name: string): void;
  duplicate(): void;
  remove(): void;
  /** Writes pending changes to the browser's storage now. */
  flush(): Promise<void>;
}

const now = (): string => new Date().toISOString();
const firstDocument = (): SavedDocument => saveNew(FIRST_ID, "המסמך הראשון שלי", createDocument(SAMPLE_TEXT), now());

/** All documents in memory, mirrored to IndexedDB shortly after each change. */
export function useLibrary(): { library: Library | null; error: string | null } {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Always the newest state, so quick successive changes never overwrite each other.
  const latest = useRef<State | null>(null);
  const unsaved = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const apply = useCallback((next: State): void => {
    latest.current = next;
    setState(next);
  }, []);
  const track = useCallback(async (...writes: Promise<void>[]): Promise<void> => {
    try {
      await Promise.all(writes);
      setError(null);
    } catch (e) {
      setError(`השמירה בדפדפן נכשלה: ${String(e)}`);
    }
  }, []);
  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current);
    const changed = latest.current?.documents.filter(({ id }) => unsaved.current.has(id)) ?? [];
    unsaved.current.clear();
    return changed.length > 0 ? track(...changed.map(store.saveDocument)) : Promise.resolve();
  }, [track]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let { documents, activeId } = await store.loadDocuments();
      if (documents.length === 0) {
        documents = [firstDocument()];
        await store.saveDocument(documents[0]!);
      }
      if (!cancelled) apply({ documents, activeId: documents.some(({ id }) => id === activeId) ? activeId! : documents[0]!.id });
    })().catch((e: unknown) => {
      if (!cancelled) setError(`טעינת המסמכים נכשלה: ${String(e)}`);
    });
    // Closing the tab right after typing must not lose the last words.
    const onHide = (): void => void flush();
    window.addEventListener("pagehide", onHide);
    return () => {
      cancelled = true;
      clearTimeout(timer.current);
      window.removeEventListener("pagehide", onHide);
    };
  }, [apply, flush]);

  const actions = useMemo(() => {
    const changeActive = (change: (saved: SavedDocument) => SavedDocument): void => {
      const { documents, activeId } = latest.current!;
      apply({ activeId, documents: documents.map((saved) => (saved.id === activeId ? { ...change(saved), updatedAt: now() } : saved)) });
      unsaved.current.add(activeId);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY);
    };
    const add = (name: string, document: StudioDocument): void => {
      const { documents } = latest.current!;
      const saved = saveNew(crypto.randomUUID(), freeName(name, documents.map((d) => d.name)), document, now());
      apply({ documents: [...documents, saved], activeId: saved.id });
      void track(store.saveDocument(saved), store.saveActiveDocument(saved.id));
    };
    const active = (): SavedDocument => latest.current!.documents.find(({ id }) => id === latest.current!.activeId)!;
    return {
      flush,
      update: ((change) => changeActive((saved) => ({ ...saved, document: change(saved.document) }))) as UpdateDocument,
      rename: (name: string) => changeActive((saved) => ({ ...saved, name })),
      select: (activeId: string) => {
        apply({ ...latest.current!, activeId });
        void track(store.saveActiveDocument(activeId));
      },
      // Paper, pen and variation carry over: they belong to the writer more than to the document.
      create: () => add(NEW_NAME, { ...active().document, questions: createDocument().questions, edits: {} }),
      duplicate: () => add(`${active().name} (עותק)`, active().document),
      remove: () => {
        const { id } = active();
        const rest = latest.current!.documents.filter((saved) => saved.id !== id);
        const writes: Promise<void>[] = [];
        unsaved.current.delete(id);
        if (rest.length === 0) {
          // There is always a document to work with.
          rest.push(saveNew(crypto.randomUUID(), NEW_NAME, createDocument(), now()));
          writes.push(store.saveDocument(rest[0]!));
        }
        apply({ documents: rest, activeId: rest[0]!.id });
        void track(store.deleteDocument(id), store.saveActiveDocument(rest[0]!.id), ...writes);
      },
    };
  }, [apply, flush, track]);

  const library = state && { ...state, ...actions, active: state.documents.find(({ id }) => id === state.activeId)! };
  return { library, error };
}

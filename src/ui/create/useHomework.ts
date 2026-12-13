import { useCallback, useEffect, useRef, useState } from "react";
import type { ImageAsset } from "../../core/layout/scene";
import { openHomework, type Homework } from "../../infra/homework";
import { useTask } from "../components/useTask";

export interface HomeworkState {
  file: Homework | null;
  /** The page on show, from 1. */
  number: number;
  /** Null while the page is being drawn. */
  page: ImageAsset | null;
  busy: boolean;
  error: string | null;
  open(file: File): void;
  turnTo(number: number): void;
}

/** The PDF with the questions. It is not saved; only the parts cut from it are. */
export function useHomework(): HomeworkState {
  const [file, setFile] = useState<Homework | null>(null);
  const [number, setNumber] = useState(1);
  const [shown, setShown] = useState<{ file: Homework; number: number; page: ImageAsset } | null>(null);
  const opening = useTask("פתיחת הקובץ נכשלה");
  const drawing = useTask("טעינת העמוד נכשלה");
  const opened = useRef<Homework | null>(null);

  const { run: draw } = drawing;
  useEffect(() => {
    if (file) draw(() => file.page(number), (page) => setShown({ file, number, page }));
  }, [file, number, draw]);
  useEffect(() => () => opened.current?.close(), []);

  const { run: load } = opening;
  const open = useCallback(
    (next: File) =>
      load(() => openHomework(next), (homework) => {
        opened.current?.close();
        opened.current = homework;
        setFile(homework);
        setNumber(1);
      }),
    [load],
  );
  const current = shown?.file === file && shown?.number === number ? shown.page : null;
  return { file, number, page: current, busy: opening.busy, error: opening.error ?? drawing.error, open, turnTo: setNumber };
}

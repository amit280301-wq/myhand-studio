import type { ReactNode } from "react";
import type { Scene } from "../../core/layout/scene";
import { EditablePage, type Selection } from "../studio/EditablePage";

interface Props {
  scene: Scene;
  selection: Selection | null;
  onSelect(selection: Selection | null): void;
  /** Stays above the pages. */
  children?: ReactNode;
}

/** All pages below each other; items can be selected, but not moved. */
export function ScenePreview({ scene, selection, onSelect, children }: Props) {
  return (
    <section className="studio-preview" aria-label="תצוגה מקדימה">
      {children}
      {scene.pages.map((page, i) => (
        <figure key={i}>
          <EditablePage page={page} ink={scene.ink} images={scene.images} label={`עמוד ${i + 1}`} selection={selection} onSelect={onSelect} />
          <figcaption>
            עמוד {i + 1} מתוך {scene.pages.length}
          </figcaption>
        </figure>
      ))}
    </section>
  );
}

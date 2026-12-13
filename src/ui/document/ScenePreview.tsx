import type { Scene } from "../../core/layout/scene";
import { PageView } from "./PageView";

export function ScenePreview({ scene }: { scene: Scene }) {
  return (
    <section className="studio-preview" aria-label="תצוגה מקדימה">
      {scene.pages.map((page, i) => (
        <figure key={i}>
          <PageView page={page} ink={scene.ink} images={scene.images} label={`עמוד ${i + 1}`} />
          <figcaption>
            עמוד {i + 1} מתוך {scene.pages.length}
          </figcaption>
        </figure>
      ))}
    </section>
  );
}

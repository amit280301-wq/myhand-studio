import { withQuestion, type StudioDocument } from "../../core/document/document";
import { withText } from "../../core/document/rebase";
import { applyStyle } from "../../core/style/pageStyle";
import { MissingGlyphs } from "../document/MissingGlyphs";
import { PageSettingsPanel } from "../document/PageSettingsPanel";
import { ScenePreview } from "../document/ScenePreview";
import type { UpdateDocument } from "../document/useLibrary";
import { useScene } from "../document/useScene";
import { AnswerEditor } from "./AnswerEditor";
import { QuestionPanel } from "./QuestionPanel";
import { StylePanel } from "./StylePanel";

interface Props {
  document: StudioDocument;
  onUpdate: UpdateDocument;
}

export function CreatePage({ document, onUpdate }: Props) {
  const { scene, profile, error } = useScene(document);
  return (
    <div className="create">
      <div className="create-form">
        <QuestionPanel
          question={document.question}
          onChange={(change) => onUpdate((d) => withQuestion(d, change(d.question)))}
        />
        <AnswerEditor text={document.text} onChange={(text) => onUpdate((d) => withText(d, text))} />
        {scene && profile && <MissingGlyphs warnings={scene.warnings} profileName={profile.name} />}
        <StylePanel onApply={(style) => onUpdate((d) => ({ ...d, page: applyStyle(d.page, style) }))} />
        <section className="panel create-section">
          <h2>הגדרות עמוד</h2>
          <PageSettingsPanel
            page={document.page}
            onChange={(change) => onUpdate((d) => ({ ...d, page: { ...d.page, ...change } }))}
          />
        </section>
      </div>
      {scene ? (
        <ScenePreview scene={scene} />
      ) : (
        <p className={error ? "notice notice-error" : "notice"}>{error ?? "טוען…"}</p>
      )}
    </div>
  );
}

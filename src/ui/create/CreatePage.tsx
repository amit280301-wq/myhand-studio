import { useState } from "react";
import type { StudioDocument } from "../../core/document/document";
import { addQuestion, appendImage, moveImage, moveQuestion, removeImage, removeQuestion, replaceImage, updateQuestion } from "../../core/document/questions";
import { applyStyle } from "../../core/style/pageStyle";
import { DemoNotice } from "../document/DemoNotice";
import { MissingGlyphs } from "../document/MissingGlyphs";
import { PageSettingsPanel } from "../document/PageSettingsPanel";
import { ScenePreview } from "../document/ScenePreview";
import type { UpdateDocument } from "../document/useLibrary";
import { useScene } from "../document/useScene";
import { HomeworkPanel } from "./HomeworkPanel";
import { QuestionCard } from "./QuestionCard";
import { StylePanel } from "./StylePanel";
import type { HomeworkState } from "./useHomework";

interface Props {
  document: StudioDocument;
  homework: HomeworkState;
  onUpdate: UpdateDocument;
  onOpenHandwriting(): void;
}

export function CreatePage({ document, homework, onUpdate, onOpenHandwriting }: Props) {
  const { scene, profile, error } = useScene(document);
  const { questions } = document;
  const [chosen, setChosen] = useState<string | null>(null);
  const index = Math.max(0, questions.findIndex(({ id }) => id === chosen));
  const active = questions[index]!;

  const add = (): void => {
    onUpdate(addQuestion);
    setChosen(addQuestion(document).questions.at(-1)!.id);
  };

  return (
    <div className="create">
      {profile && <DemoNotice profile={profile} onOpenHandwriting={onOpenHandwriting} />}
      <div className="create-form">
        <HomeworkPanel
          homework={homework}
          target={{ number: index + 1, shots: active.images.length }}
          onCrop={(image) => onUpdate((d) => appendImage(d, active.id, image))}
        />
        {questions.map((question, i) => (
          <QuestionCard
            key={question.id}
            question={question}
            number={i + 1}
            count={questions.length}
            active={question === active}
            onActivate={() => setChosen(question.id)}
            onChange={(change) => onUpdate((d) => updateQuestion(d, question.id, change))}
            onMove={(by) => onUpdate((d) => moveQuestion(d, question.id, by))}
            onRemove={() => onUpdate((d) => removeQuestion(d, question.id))}
            images={{
              append: (added) => onUpdate((d) => added.reduce((next, shot) => appendImage(next, question.id, shot), d)),
              replace: (image, next) => onUpdate((d) => replaceImage(d, question.id, image, next)),
              remove: (image) => onUpdate((d) => removeImage(d, question.id, image)),
              move: (image, by) => onUpdate((d) => moveImage(d, question.id, image, by)),
            }}
          />
        ))}
        <button className="add-question" onClick={add}>+ הוסף שאלה</button>
        <p className="hint">שורה שמתחילה ב-"א." או ב-"1." היא סעיף. שורה ריקה יוצרת רווח. נוסחאות LaTeX: <bdi dir="ltr">$...$</bdi> בתוך השורה, <bdi dir="ltr">$$...$$</bdi> בשורה נפרדת. <bdi dir="ltr">{"\\boxed{...}"}</bdi> מקיף תשובה סופית במסגרת.</p>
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

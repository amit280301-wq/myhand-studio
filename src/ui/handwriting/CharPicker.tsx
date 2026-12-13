import { useState } from "react";
import { charStatus, type CharStatus, type CoverageReport } from "../../core/handwriting/coverage";
import { TARGET_VARIANTS, type HandwritingProfile } from "../../core/handwriting/types";

const STATUS_LABELS: Record<CharStatus, string> = {
  complete: "מוכן",
  partial: "חלקי",
  demo: "דוגמה",
  missing: "חסר",
};

interface Props {
  profile: HandwritingProfile;
  report: CoverageReport;
  selected: string;
  onSelect(char: string): void;
}

export function CharPicker({ profile, report, selected, onSelect }: Props) {
  const [groupId, setGroupId] = useState(
    () => report.groups.find((g) => g.group.chars.includes(selected))?.group.id ?? "hebrew",
  );
  const current = report.groups.find((g) => g.group.id === groupId)!;
  const { chars } = current.group;
  const own = (char: string): number => (profile.glyphs[char] ?? []).filter((v) => v.source !== "demo").length;
  const start = chars.indexOf(selected) + 1;
  const nextIncomplete = [...chars.slice(start), ...chars.slice(0, start)].find(
    (c) => c !== selected && charStatus(profile, c) !== "complete",
  );

  return (
    <section className="panel picker">
      <div className="group-tabs" role="tablist" aria-label="קבוצות תווים">
        {report.groups.map(({ group, counts }) => (
          <button
            key={group.id}
            role="tab"
            aria-selected={group.id === groupId}
            onClick={() => {
              setGroupId(group.id);
              onSelect(group.chars[0]!);
            }}
          >
            {group.label}
            <small>
              {counts.complete}/{group.chars.length}
            </small>
          </button>
        ))}
      </div>
      <div className="char-grid" dir={groupId === "hebrew" ? "rtl" : "ltr"}>
        {chars.map((char) => {
          const status = charStatus(profile, char);
          return (
            <button
              key={char}
              className={`char char-${status}`}
              aria-pressed={char === selected}
              aria-label={`${char}, ${STATUS_LABELS[status]}, ${own(char)} מתוך ${TARGET_VARIANTS}`}
              onClick={() => onSelect(char)}
            >
              <bdi>{char}</bdi>
              <small>
                {own(char)}/{TARGET_VARIANTS}
              </small>
            </button>
          );
        })}
      </div>
      <footer className="picker-footer">
        <ul className="legend">
          {(Object.keys(STATUS_LABELS) as CharStatus[]).map((status) => (
            <li key={status}>
              <i className={`char-${status}`} />
              {STATUS_LABELS[status]}
            </li>
          ))}
        </ul>
        <button disabled={!nextIncomplete} onClick={() => nextIncomplete && onSelect(nextIncomplete)}>
          לתו הבא שלא הושלם
        </button>
      </footer>
    </section>
  );
}

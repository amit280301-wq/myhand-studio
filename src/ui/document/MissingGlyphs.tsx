import type { LayoutWarning } from "../../core/layout/scene";

export function MissingGlyphs({ warnings, profileName }: { warnings: readonly LayoutWarning[]; profileName: string }) {
  if (warnings.length === 0) return null;
  const list = (kind: LayoutWarning["kind"], title: string) => {
    const found = warnings.filter((warning) => warning.kind === kind);
    if (found.length === 0) return null;
    return (
      <p>
        {title}:{" "}
        {found.map(({ char, count }) => (
          <bdi key={char} className="missing-char">
            {char}
            {count > 1 && <small> ×{count}</small>}
          </bdi>
        ))}
      </p>
    );
  };
  const borrowed = warnings.filter(({ kind }) => kind === "fallback-glyph").length;
  return (
    <div className="notice notice-warning" role="status">
      {list("missing-glyph", `תווים שחסרים בכתב "${profileName}"`)}
      {list(
        "fallback-glyph",
        borrowed === 1
          ? "תו אחד נכתב בכתב הדוגמה כי עדיין אין אותו בפרופיל שלך"
          : `${borrowed} תווים נכתבו בכתב הדוגמה כי עדיין אין אותם בפרופיל שלך`,
      )}
      {list("unknown-command", "פקודות LaTeX לא מוכרות")}
    </div>
  );
}

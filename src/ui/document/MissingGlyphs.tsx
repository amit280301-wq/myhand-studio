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
  return (
    <div className="notice notice-warning" role="status">
      {list("missing-glyph", `תווים שחסרים בכתב "${profileName}"`)}
      {list("unknown-command", "פקודות LaTeX לא מוכרות")}
    </div>
  );
}

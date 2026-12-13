import type { LayoutWarning } from "../../core/layout/scene";

export function MissingGlyphs({ warnings, profileName }: { warnings: readonly LayoutWarning[]; profileName: string }) {
  if (warnings.length === 0) return null;
  return (
    <div className="notice notice-warning" role="status">
      <p>
        תווים שחסרים בכתב "{profileName}":{" "}
        {warnings.map(({ char, count }) => (
          <bdi key={char} className="missing-char">
            {char}
            {count > 1 && <small> ×{count}</small>}
          </bdi>
        ))}
      </p>
    </div>
  );
}

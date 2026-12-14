import type { Backup } from "./useBackup";

/** Asks before a backup replaces the user's work, and shows what went wrong. */
export function BackupStatus({ backup: { busy, error, pending, confirm, dismiss } }: { backup: Backup }) {
  return (
    <>
      {pending && (
        <div className="notice notice-warning" role="alertdialog" aria-label="שחזור מגיבוי">
          <span>
            בגיבוי: {pending.documents.length} מסמכים, {pending.profiles.length} כתבים, {pending.pageStyles.length} סגנונות.
            הוא יחליף את כל מה ששמור כאן, ואי אפשר לבטל.
          </span>
          <div className="profile-row">
            <button className="danger" disabled={busy} onClick={confirm}>החלפה בגיבוי</button>
            <button onClick={dismiss}>ביטול</button>
          </div>
        </div>
      )}
      {error && <p className="notice notice-error" role="alert">{error}</p>}
    </>
  );
}

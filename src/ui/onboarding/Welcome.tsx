import { BackupStatus } from "../backup/BackupStatus";
import type { Backup } from "../backup/useBackup";
import { FileButton } from "../components/FileButton";
import { GuideProgress } from "./GuideBar";

interface Props {
  backup: Backup;
  onStart(): void;
  onDemo(): void;
  onSkip(): void;
}

/** The landing page, which is also the first step of the guide. */
export function Welcome({ backup, onStart, onDemo, onSkip }: Props) {
  return (
    <section className="welcome" aria-labelledby="welcome-title">
      <div className="welcome-intro">
        <h2 id="welcome-title">שיעורי הבית שלך, בכתב היד שלך</h2>
        <p>מקלידים תשובות, ומקבלים דף A4 שנראה כאילו נכתב ביד. כולל עברית, אנגלית, נוסחאות וצילומי מסך של השאלות, עם ייצוא ל-PDF.</p>
        <p className="welcome-private">הכול נשאר פרטי, בדפדפן שלך. שום דבר לא עולה לשרת.</p>
      </div>
      <div className="welcome-choices">
        <div className="panel welcome-main">
          <h3>כבר יש לי פרופיל</h3>
          <p>אין צורך לכייל שוב. ייצא גיבוי מהאפליקציה הישנה והעלה כאן. מתאים גם קובץ של פרופיל יחיד.</p>
          <FileButton
            label={backup.busy ? "רגע…" : "כבר יש לי פרופיל – בחירת קובץ"}
            accept=".json,application/json"
            disabled={backup.busy}
            onFile={backup.importFile}
          />
          <BackupStatus backup={backup} />
        </div>
        <div className="panel">
          <h3>פעם ראשונה?</h3>
          <p>נעבור יחד על השלבים: מדף כיול ריק ועד המסמך הראשון.</p>
          <button onClick={onStart}>אני חדש כאן — נתחיל</button>
        </div>
      </div>
      <div className="welcome-footer">
        <GuideProgress step={0} />
        <button className="link" onClick={onDemo}>נסה קודם עם כתב דמו</button>
        <button className="link" onClick={onSkip}>דלג</button>
      </div>
    </section>
  );
}

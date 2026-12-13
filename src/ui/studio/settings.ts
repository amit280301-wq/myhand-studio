import type { LayoutOptions, Variation } from "../../core/layout/options";
import { uniformVariation } from "../../core/layout/options";

export interface StudioSettings {
  text: string;
  seed: number;
  /** Multiplies every entry of `variation`. */
  amount: number;
  variation: Variation;
  background: LayoutOptions["background"];
}

export const SAMPLE_TEXT = `שאלה 1

נסמן ב-X את מספר ההצלחות מתוך 10 ניסויים בלתי תלויים, כאשר ההסתברות להצלחה בכל ניסוי היא p = 0.3. לכן X מתפלג בינומית עם הפרמטרים (n=10, p=0.3), ונוכל להשתמש בנוסחה שלמדנו בהרצאה (ראו פרק 4).

א. נחשב את ההסתברות לקבל בדיוק שלוש הצלחות: P(X=3) = 0.267. כלומר, בכ-27% מהמקרים נקבל בדיוק 3 הצלחות.

ב. התוחלת היא E(X) = 10 · 0.3 = 3, והשונות היא Var(X) = 2.1. מכאן שסטיית התקן היא בערך 1.45.

ג. לפי משפט הגבול המרכזי (Central Limit Theorem), עבור n גדול מספיק ההתפלגות של הממוצע קרובה להתפלגות נורמלית, ולכן אפשר להשתמש בקירוב גם כאשר המדגם כולל 100 תצפיות או יותר.

לסיכום:
1. ההסתברות קטנה ככל שמתרחקים מהתוחלת.
2. הקירוב הנורמלי טוב יותר כאשר n גדול.`;

export const INITIAL_SETTINGS: StudioSettings = {
  text: SAMPLE_TEXT,
  seed: 7,
  amount: 1,
  variation: uniformVariation(1),
  background: "ruled",
};

export const scaledVariation = ({ amount, variation: v }: StudioSettings): Variation => ({
  size: v.size * amount,
  slant: v.slant * amount,
  baseline: v.baseline * amount,
  spacing: v.spacing * amount,
  strokeWidth: v.strokeWidth * amount,
  ink: v.ink * amount,
});

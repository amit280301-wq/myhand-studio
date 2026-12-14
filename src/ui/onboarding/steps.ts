import type { Mode } from "../handwriting/HandwritingPage";

export type TabId = "handwriting" | "create" | "studio";

/** A place in the app that the guide can open. */
export interface Place {
  tab: TabId;
  mode?: Mode;
  /** The id of the element to scroll to. */
  anchor?: string;
}

interface Step {
  title: string;
  text: string;
  tips: readonly string[];
  action: { label: string; place: Place };
}

/** The steps after the welcome. */
export const STEPS: readonly Step[] = [
  {
    title: "מורידים דפי כיול",
    text: "בדף הכיול יש חמש משבצות לכל תו. בוחרים אילו תווים לכלול ומורידים PDF.",
    tips: ["מדפיסים על A4, או פותחים באייפד וכותבים עם Apple Pencil.", "לנוסחאות סמנו גם אנגלית, מתמטיקה ויוונית."],
    action: { label: "להורדת הדפים", place: { tab: "handwriting", mode: "sheet", anchor: "sheet-download" } },
  },
  {
    title: "ממלאים ביד",
    text: "כותבים כל תו חמש פעמים, בכתב הרגיל שלכם. ההבדלים הקטנים הם מה שנראה טבעי.",
    tips: ["עט כהה, בלי לצאת מהמשבצת.", "אפשר לעצור ולהמשיך מחר: המדריך זוכר איפה הייתם."],
    action: { label: "אין מדפסת? לציור במסך", place: { tab: "handwriting", mode: "draw" } },
  },
  {
    title: "סורקים או מצלמים",
    text: "סריקה נותנת את התוצאה הטובה ביותר, וגם צילום בטלפון מתאים. מהאייפד פשוט מייצאים PDF.",
    tips: ["ארבעת הריבועים השחורים בפינות צריכים להיראות.", "מצלמים מלמעלה, באור אחיד ובלי צל."],
    action: { label: "הקובץ מוכן? לאזור ההעלאה", place: { tab: "handwriting", mode: "sheet", anchor: "sheet-upload" } },
  },
  {
    title: "מעלים את הדפים",
    text: "בוחרים את קובצי ה-PDF או התמונות, גם כמה יחד. הזיהוי נעשה בדפדפן, והקבצים לא נשלחים לשום מקום.",
    tips: ["אם הפינות לא זוהו, בוחרים ידנית איזה דף זה."],
    action: { label: "להעלאת הקבצים", place: { tab: "handwriting", mode: "sheet", anchor: "sheet-upload" } },
  },
  {
    title: "בודקים את מה שזוהה",
    text: "אחרי ההעלאה מופיעים כל התווים שזוהו. לחיצה על תו לא מוצלח דוחה אותו, והכפתור הכחול שומר את השאר.",
    tips: ["תו שחסר נכתב בינתיים בכתב הדוגמה, ואפשר להשלים אותו בציור."],
    action: { label: "לבדיקת התווים", place: { tab: "handwriting", mode: "sheet" } },
  },
  {
    title: "בוחרים סגנון עמוד ויוצרים מסמך",
    text: "בוחרים דף שורות או משבצות, מוסיפים צילום של השאלה, כותבים תשובה ומייצאים PDF מהסטודיו.",
    tips: ["אפשר ללמוד סגנון מדף פתור שלכם.", "פותרים עם ChatGPT, Claude או Gemini? הכפתור ״פרומפט ל-AI״ למעלה נותן תשובות מוכנות להדבקה.", "מדי פעם כדאי ללחוץ למעלה על ״גיבוי / ייצוא הכל״."],
    action: { label: "לבחירת סגנון עמוד", place: { tab: "create", anchor: "page-style" } },
  },
];

/** With the welcome. */
export const STEP_COUNT = STEPS.length + 1;

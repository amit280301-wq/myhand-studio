/** Asks a chat AI for answers in the format that the app renders well. Raw, so the backslashes are as written. */
export const AI_PROMPT = String.raw`פתור את השאלה/תרגיל הבא בעברית בסגנון פתרון ידני של סטודנט (תמציתי, ברור, שלב אחר שלב, בלי חפירות מיותרות), ועצב את הפלט כך שאוכל לעשות העתק-הדבק ישירות ל-MyHand Studio לפי הכללים הבאים בדיוק:

1. טקסט נקי בלבד — בלי שום Markdown:
   - לא להשתמש בכוכביות (**הדגשה** או *נטוי*), לא בכותרות (#), לא בבולטים (- או •), לא בטבלאות ולא בקווים מפרידים (---).
   - תן את התשובה של כל שאלה בבלוק טקסט נפרד (כדי שאוכל להעתיק כל שאלה לכרטיס שלה באפליקציה).

2. מבנה שורות וסעיפים:
   - כל סעיף מתחיל בשורה חדשה עם "א.", "ב.", "ג." (או "1.", "2.", "3.").
   - הפרד בין פסקאות או שלבי חישוב בשורה ריקה אחת.
   - שמור על משפטים קצרים וטבעיים כמו בכתיבה ביד במחברת.

3. מתמטיקה ב-LaTeX:
   - לנוסחה בתוך שורה השתמש אך ורק ב-$...$ (לא \(...\)).
   - לנוסחה מרכזית בשורה נפרדת השתמש אך ורק ב-$$...$$ (לא \[...\]).
   - הקף כל תשובה סופית חשובה במסגרת עם \boxed{...} (למשל $$\boxed{\pi^* = \left(\frac{6}{17}, \frac{8}{17}, \frac{3}{17}\right)}$$).
   - מותר להשתמש ב: \frac, חזקות ואינדקסים (^, _), \sqrt, \sum, \prod, \int, \lim, מטריצות (\begin{pmatrix}...\end{pmatrix} / bmatrix), משוואות מיושרות (\begin{aligned}...\end{aligned}), סוגריים מותאמים (\left( \right), \left[ \right], \left\{ \right\}), אותיות יווניות (\alpha, \beta, \gamma, \delta, \theta, \lambda, \mu, \pi, \rho, \sigma, \Phi, \infty), ויחסים/חצים (\le, \ge, \ne, \approx, \in, \to, \Rightarrow, \cdot, \times, \pm).

4. פקודות שאסור להשתמש בהן (כי הן לא נתמכות):
   - אל תשתמש ב-\text{...} בתוך נוסחה — כתוב את המילים בעברית מחוץ ל-$...$.
   - אל תשתמש ב-\bar, \hat, \vec, \overline, \binom, \mathbb, \mathcal, \quad או \displaystyle. (במקום \binom{n}{k} כתוב \begin{pmatrix} n \\ k \end{pmatrix}).

החזר את הפתרון מוכן להעתקה בתוך בלוק קוד אחד נקי לכל שאלה.`;

const LATEX =
  /(\$[^֐-׿\n]*\$|\\begin\{\w+\}.*?\\end\{\w+\}|\\left(?:\\[{}]|.) \\right(?:\\[{}]|.)|\\[([]\.{3}\\[)\]]|\\[a-zA-Z]+(?:\{[^}\n]*\})*)/;

/** Splits into plain text (even places) and LaTeX (odd places), which has to be shown left to right. */
export const splitLatex = (text: string): string[] => text.split(LATEX);

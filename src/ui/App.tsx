import { useState } from "react";
import { Placeholder } from "./components/Placeholder";
import { HandwritingPage } from "./handwriting/HandwritingPage";

const TABS = [
  { id: "handwriting", label: "הכתב שלי" },
  { id: "create", label: "יצירת מסמך" },
  { id: "studio", label: "סטודיו" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function App() {
  const [tab, setTab] = useState<TabId>("handwriting");
  return (
    <div className="app">
      <header className="app-header">
        <h1 className="brand">
          MyHand <span>Studio</span>
        </h1>
        <nav className="tabs" role="tablist" aria-label="ניווט ראשי">
          {TABS.map(({ id, label }) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main className="app-main">
        {tab === "handwriting" && <HandwritingPage />}
        {tab === "create" && (
          <Placeholder title="יצירת מסמך" text="כאן יוקלדו התשובות ויצורפו השאלות. המסך הזה עדיין לא נבנה." />
        )}
        {tab === "studio" && (
          <Placeholder title="סטודיו" text="כאן תופיע תצוגת A4 חיה עם ייצוא ל-PDF. המסך הזה עדיין לא נבנה." />
        )}
      </main>
    </div>
  );
}

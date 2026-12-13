import { useState } from "react";
import { Placeholder } from "./components/Placeholder";
import { HandwritingPage } from "./handwriting/HandwritingPage";
import { INITIAL_SETTINGS } from "./studio/settings";
import { StudioPage } from "./studio/StudioPage";

const TABS = [
  { id: "handwriting", label: "הכתב שלי" },
  { id: "create", label: "יצירת מסמך" },
  { id: "studio", label: "סטודיו" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function App() {
  const [tab, setTab] = useState<TabId>("handwriting");
  // Kept here so the text survives switching tabs.
  const [studio, setStudio] = useState(INITIAL_SETTINGS);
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
        {tab === "studio" && <StudioPage settings={studio} onChange={setStudio} />}
      </main>
    </div>
  );
}

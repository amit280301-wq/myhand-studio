import { useState } from "react";
import { CreatePage } from "./create/CreatePage";
import { useDocument } from "./document/useDocument";
import { HandwritingPage } from "./handwriting/HandwritingPage";
import { StudioPage } from "./studio/StudioPage";

const TABS = [
  { id: "handwriting", label: "הכתב שלי" },
  { id: "create", label: "יצירת מסמך" },
  { id: "studio", label: "סטודיו" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function App() {
  const [tab, setTab] = useState<TabId>("handwriting");
  // Shared by the "create" and "studio" tabs.
  const { document, update, error } = useDocument();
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
        {tab !== "handwriting" && error && <p className="notice notice-error">{error}</p>}
        {tab === "create" && document && <CreatePage document={document} onUpdate={update} />}
        {tab === "studio" && document && <StudioPage document={document} onUpdate={update} />}
      </main>
    </div>
  );
}

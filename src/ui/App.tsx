import { useState } from "react";
import { CreatePage } from "./create/CreatePage";
import { useHomework } from "./create/useHomework";
import { DocumentBar } from "./document/DocumentBar";
import { useLibrary } from "./document/useLibrary";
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
  /** Counts restored backups. */
  const [restored, setRestored] = useState(0);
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
      {/* A new key makes everything load again. */}
      <Main key={restored} tab={tab} onOpenHandwriting={() => setTab("handwriting")} onRestored={() => setRestored((n) => n + 1)} />
    </div>
  );
}

function Main({ tab, onOpenHandwriting, onRestored }: { tab: TabId; onOpenHandwriting(): void; onRestored(): void }) {
  // Shared by the "create" and "studio" tabs.
  const { library, error } = useLibrary();
  // Here, so that the PDF stays open while looking at another tab.
  const homework = useHomework();
  return (
    <main className="app-main">
      {tab === "handwriting" && <HandwritingPage />}
      {tab !== "handwriting" && error && <p className="notice notice-error">{error}</p>}
      {tab !== "handwriting" && library && (
        <>
          <DocumentBar library={library} onRestored={onRestored} />
          {tab === "create" && (
            <CreatePage document={library.active.document} homework={homework} onUpdate={library.update} onOpenHandwriting={onOpenHandwriting} />
          )}
          {tab === "studio" && (
            <StudioPage id={library.active.id} document={library.active.document} onUpdate={library.update} onOpenHandwriting={onOpenHandwriting} />
          )}
        </>
      )}
    </main>
  );
}

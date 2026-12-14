import { useState } from "react";
import { AiPromptButton } from "./AiPromptPanel";
import { BackupStatus } from "./backup/BackupStatus";
import { useBackup } from "./backup/useBackup";
import { FileButton } from "./components/FileButton";
import { CreatePage } from "./create/CreatePage";
import { useHomework } from "./create/useHomework";
import { DocumentBar } from "./document/DocumentBar";
import { useLibrary } from "./document/useLibrary";
import { HandwritingPage, type Mode } from "./handwriting/HandwritingPage";
import { GuideBar } from "./onboarding/GuideBar";
import type { Place, TabId } from "./onboarding/steps";
import { useOnboarding, type Onboarding } from "./onboarding/useOnboarding";
import { Welcome } from "./onboarding/Welcome";
import { StudioPage } from "./studio/StudioPage";
import { useHistory } from "./studio/useHistory";

const TABS: readonly { id: TabId; label: string }[] = [
  { id: "handwriting", label: "הכתב שלי" },
  { id: "create", label: "יצירת מסמך" },
  { id: "studio", label: "סטודיו" },
];

/** The page may still have to load its data, so this tries for about a second. */
function scrollToId(id: string, tries = 60): void {
  const element = document.getElementById(id);
  if (element) element.scrollIntoView({ behavior: "smooth", block: "center" });
  else if (tries > 0) requestAnimationFrame(() => scrollToId(id, tries - 1));
}

export function App() {
  const [place, setPlace] = useState<{ tab: TabId; mode: Mode }>({ tab: "handwriting", mode: "draw" });
  /** Counts imported files. */
  const [imported, setImported] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const onboarding = useOnboarding();

  const open = ({ tab, mode, anchor }: Place): void => {
    setPlace((current) => ({ tab, mode: mode ?? current.mode }));
    setMessage(null);
    if (anchor) scrollToId(anchor);
  };
  return (
    // A new key makes everything load again.
    <Workspace
      key={imported}
      {...place}
      message={message}
      onboarding={onboarding}
      onOpen={open}
      onImported={(text) => {
        onboarding.complete();
        open({ tab: "create" });
        setMessage(text);
        setImported((n) => n + 1);
      }}
    />
  );
}

interface Props {
  tab: TabId;
  mode: Mode;
  message: string | null;
  onboarding: Onboarding;
  onOpen(place: Place): void;
  onImported(message: string): void;
}

function Workspace({ tab, mode, message, onboarding, onOpen, onImported }: Props) {
  // Shared by the "create" and "studio" tabs.
  const { library, error } = useLibrary();
  const history = useHistory(library?.active.id ?? "", library?.update ?? (() => undefined));
  // Here, so that the PDF stays open while looking at another tab.
  const homework = useHomework();
  const backup = useBackup(library, onImported);
  const { step } = onboarding;
  const welcome = step === 0;
  const open = (place: Place): void => {
    backup.dismiss();
    onOpen(place);
  };
  const goTo = (next: number): void => {
    backup.dismiss();
    onboarding.goTo(next);
  };
  const openHandwriting = (): void => open({ tab: "handwriting" });
  const leaveWelcome = (next: TabId): void => {
    if (welcome) onboarding.skip();
    open({ tab: next });
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="brand">
          MyHand <span>Studio</span>
        </h1>
        <nav className="tabs" role="tablist" aria-label="ניווט ראשי">
          {TABS.map(({ id, label }) => (
            <button key={id} role="tab" aria-selected={!welcome && tab === id} onClick={() => leaveWelcome(id)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="header-actions">
          <button onClick={onboarding.open}>איך מתחילים?</button>
          <AiPromptButton />
          <button disabled={backup.busy} title="קובץ אחד עם כל הכתבים, סגנונות העמוד והמסמכים" onClick={backup.exportAll}>
            גיבוי / ייצוא הכל
          </button>
          <FileButton label="שחזור מגיבוי" accept=".json,application/json" disabled={backup.busy} onFile={backup.importFile} />
        </div>
      </header>
      <main className="app-main">
        {(tab !== "handwriting" || welcome) && error && <p className="notice notice-error">{error}</p>}
        {welcome && (
          <Welcome
            backup={backup}
            onStart={() => goTo(1)}
            onDemo={() => leaveWelcome("create")}
            onSkip={onboarding.skip}
          />
        )}
        {/* Only hidden, so that going back to the welcome does not lose anything on the page. */}
        <div hidden={welcome}>
          {!welcome && <BackupStatus backup={backup} />}
          {message && <p className="notice notice-ok" role="status">{message}</p>}
          {step !== null && step > 0 && (
            <GuideBar
              step={step}
              onStep={goTo}
              onOpen={open}
              onSkip={onboarding.skip}
              onFinish={() => {
                onboarding.complete();
                open({ tab: "create" });
              }}
            />
          )}
          {tab === "handwriting" && <HandwritingPage mode={mode} onMode={(next) => open({ tab, mode: next })} />}
          {tab !== "handwriting" && library && (
            <>
              <DocumentBar library={library} />
              {tab === "create" && (
                <CreatePage id={library.active.id} document={library.active.document} homework={homework} history={history} onOpenHandwriting={openHandwriting} />
              )}
              {tab === "studio" && (
                <StudioPage id={library.active.id} document={library.active.document} history={history} onOpenHandwriting={openHandwriting} />
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import { Toaster } from "sonner";
import { startLive } from "./lib/live";
import { SkyProvider, useSky } from "./lib/useSky";
import { Office } from "./scene/Office";
import { SkyBackdrop } from "./components/SkyBackdrop";
import { ProfileCard } from "./components/ProfileCard";
import { TopBar } from "./components/chrome/TopBar";
import { Dock, type Panel } from "./components/chrome/Dock";
import { Wire } from "./components/chrome/Wire";
import { BriefSheet } from "./components/sheets/BriefSheet";
import { RunsSheet } from "./components/sheets/RunsSheet";
import { DraftsSheet } from "./components/sheets/DraftsSheet";
import { LedgerSheet } from "./components/sheets/LedgerSheet";
import { StudySheet } from "./components/sheets/StudySheet";
import { SettingsDialog } from "./components/SettingsDialog";

export default function App() {
  return (
    <SkyProvider>
      <Cabinet />
    </SkyProvider>
  );
}

function Cabinet() {
  const [selected, setSelected] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [settings, setSettings] = useState(false);
  const { sky } = useSky();
  useEffect(() => startLive(), []);

  const closeCard = useCallback(() => setSelected(null), []);
  const closePanel = useCallback(() => setPanel(null), []);
  const openSettings = useCallback(() => setSettings(true), []);

  return (
    <div className="relative h-full w-full">
      <SkyBackdrop />
      <Office selected={selected} onSelect={setSelected} focus={null} />

      <TopBar onSettings={openSettings} onMinister={setSelected} />
      <Wire hidden={!!panel} onOpen={() => setPanel("runs")} />
      <Dock panel={panel} onPanel={setPanel} />

      <BriefSheet open={panel === "brief"} onClose={closePanel} onStarted={() => setPanel("runs")} onSettings={openSettings} />
      <RunsSheet open={panel === "runs"} onClose={closePanel} onOpenDraft={() => setPanel("drafts")} />
      <DraftsSheet open={panel === "drafts"} onClose={closePanel} />
      <LedgerSheet open={panel === "ledger"} onClose={closePanel} />
      <StudySheet open={panel === "study"} onClose={closePanel} onRuns={() => setPanel("runs")} onSettings={openSettings} />

      <ProfileCard agentId={selected} onClose={closeCard} />
      <SettingsDialog open={settings} onClose={() => setSettings(false)} />

      <Toaster
        position="top-center"
        offset={76}
        theme={sky.theme}
        toastOptions={{ style: { borderRadius: 16, fontFamily: "var(--font-sans)", fontSize: 13.5, background: "var(--color-s1)", color: "var(--color-ink)", border: "1px solid var(--color-line-soft)" } }}
      />
    </div>
  );
}

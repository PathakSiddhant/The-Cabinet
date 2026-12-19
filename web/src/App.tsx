import { useCallback, useEffect, useState } from "react";
import { startLive } from "./lib/live";
import { SkyProvider } from "./lib/useSky";
import { Office } from "./scene/Office";
import { SkyBackdrop } from "./components/SkyBackdrop";
import { ProfileCard } from "./components/ProfileCard";

export default function App() {
  const [selected, setSelected] = useState<string | null>(null);
  const close = useCallback(() => setSelected(null), []);
  useEffect(() => startLive(), []);
  return (
    <SkyProvider>
      <div className="relative h-full w-full">
        <SkyBackdrop />
        <Office selected={selected} onSelect={setSelected} focus={null} />
        <ProfileCard agentId={selected} onClose={close} />
      </div>
    </SkyProvider>
  );
}

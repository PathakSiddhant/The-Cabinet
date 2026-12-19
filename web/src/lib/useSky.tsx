import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_PLACE, requestPlace, savedPlace, skyAt, type Place, type SkyState } from "./sky";

interface SkyCtx {
  sky: SkyState;
  place: Place;
  /** Minutes added to "now" for previewing other times of day. 0 means live. */
  preview: number;
  setPreview: (m: number) => void;
}

const Ctx = createContext<SkyCtx | null>(null);

export function SkyProvider({ children }: { children: ReactNode }) {
  const [place, setPlace] = useState<Place>(() => savedPlace() ?? DEFAULT_PLACE);
  const [now, setNow] = useState(() => Date.now());
  const [preview, setPreview] = useState(() => {
    const t = new URLSearchParams(location.search).get("t"); // ?t=18:40 previews a time today (IST)
    if (!t) return 0;
    const [h, m] = t.split(":").map(Number);
    const ist = new Date(Date.now() + 5.5 * 3600_000);
    const cur = ist.getUTCHours() * 60 + ist.getUTCMinutes();
    return h * 60 + (m || 0) - cur;
  });

  useEffect(() => {
    requestPlace().then(setPlace);
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const sky = useMemo(() => skyAt(new Date(now + preview * 60_000), place.lat, place.lng), [now, preview, place]);

  // The whole interface follows the sky: light by day, dark by night.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = sky.theme;
    root.style.setProperty("--sky-top", sky.skyTop);
    root.style.setProperty("--sky-horizon", sky.skyHorizon);
    root.style.setProperty("--stars", String(sky.stars));
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", sky.skyTop);
  }, [sky]);

  return <Ctx.Provider value={{ sky, place, preview, setPreview }}>{children}</Ctx.Provider>;
}

export function useSky() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useSky outside SkyProvider");
  return c;
}

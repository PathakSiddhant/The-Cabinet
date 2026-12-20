import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useLive } from "../../lib/live";
import { useSky } from "../../lib/useSky";
import { IconMoon, IconRestart, IconSettings, IconSun, LogoClaude, LogoGmail } from "../icons";
import { EASE } from "../ui";

const bar = "flex h-12 items-center rounded-[16px] backdrop-blur-md";
const barStyle = { background: "color-mix(in oklab, var(--color-s1) 88%, transparent)", boxShadow: "0 10px 30px -14px oklch(0.2 0.04 250 / 0.35), 0 0 0 1px oklch(0.2 0.03 250 / 0.06)" };

export function TopBar({ onSettings, onMinister }: { onSettings: () => void; onMinister: (id: string) => void }) {
  const system = useLive((s) => s.system);
  const online = useLive((s) => s.online);
  const agents = useLive((s) => s.agents);
  const ministers = Object.values(agents);
  const working = ministers.filter((a) => a.presence.mood === "working").length;

  return (
    <header className="pointer-events-none absolute inset-x-4 top-4 flex items-start justify-between gap-3" style={{ zIndex: "var(--z-chrome)" }}>
      {/* Brand and roster */}
      <div className={`${bar} pointer-events-auto gap-3 pr-2 pl-3`} style={barStyle}>
        <img src="/seal.svg" alt="" className="size-7" />
        <div className="leading-none">
          <div className="font-display text-[17px] font-bold tracking-[-0.02em]">The Cabinet</div>
          <div className="mt-1 text-[11.5px]" style={{ color: "var(--color-ink-3)" }}>
            {!online ? "Reconnecting to the office" : working ? `${working} of ${ministers.length} at work` : ministers.length === 1 ? "1 minister, all quiet" : `${ministers.length} ministers, all quiet`}
          </div>
        </div>
        <div className="mx-1 h-6 w-px" style={{ background: "var(--color-line-soft)" }} />
        <div className="flex -space-x-2">
          {ministers.map((a) => (
            <button
              key={a.manifest.id}
              onClick={() => onMinister(a.manifest.id)}
              title={`${a.manifest.name}, ${a.manifest.portfolio}`}
              className="relative size-9 overflow-hidden rounded-full ring-2 ring-[var(--color-s1)] transition-transform duration-200 hover:z-10 hover:-translate-y-0.5"
              style={{ background: a.manifest.character.palette.accent }}
            >
              <img src={`/agents/${a.manifest.id}.webp`} alt={a.manifest.name} className="size-full origin-top scale-[1.7] object-cover object-top" />
              {a.presence.mood !== "idle" && <span className="live-dot absolute right-0 bottom-0 size-2.5 rounded-full ring-2 ring-white" style={{ background: a.presence.mood === "working" ? "#ffc933" : "#ef7f61" }} />}
            </button>
          ))}
        </div>
      </div>

      {/* Status, sky and settings */}
      <div className="pointer-events-auto flex items-start gap-2">
        <div className={`${bar} gap-1 px-1.5`} style={barStyle}>
          <Status icon={<LogoClaude className="size-[17px]" />} label="Claude" ok={system?.claude.ok} okText="Signed in" badText="Not signed in" onClick={onSettings} />
          <Status icon={<LogoGmail className="size-[17px]" />} label="Gmail" ok={system?.google.connected} okText={system?.google.email ?? "Connected"} badText="Not connected yet" onClick={onSettings} />
        </div>
        <SkyDial />
        <button onClick={onSettings} aria-label="Settings" className={`${bar} w-12 justify-center transition-transform duration-200 hover:scale-105`} style={barStyle}>
          <IconSettings className="size-[22px]" />
        </button>
      </div>
    </header>
  );
}

function Status({ icon, label, ok, okText, badText, onClick }: { icon: React.ReactNode; label: string; ok?: boolean; okText: string; badText: string; onClick: () => void }) {
  return (
    <button onClick={onClick} title={`${label}: ${ok ? okText : badText}`} className="flex h-9 items-center gap-2 rounded-[11px] px-2.5 text-[12.5px] font-semibold transition-colors hover:bg-[var(--color-s2)]">
      {icon}
      <span className="hidden lg:inline">{label}</span>
      <span className="size-2 rounded-full" style={{ background: ok === undefined ? "var(--color-line)" : ok ? "oklch(0.68 0.15 150)" : "oklch(0.72 0.16 55)" }} />
    </button>
  );
}

/** The current phase of the real sky. Open it to scrub through the day and watch the office relight. */
function SkyDial() {
  const { sky, preview, setPreview } = useSky();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).format(sky.date);
  const night = sky.theme === "dark";
  const Glyph = night ? IconMoon : IconSun;

  // IST minutes since midnight for the slider.
  const istNow = (() => {
    const d = new Date(Date.now() + 5.5 * 3600_000);
    return d.getUTCHours() * 60 + d.getUTCMinutes();
  })();
  const value = (((istNow + preview) % 1440) + 1440) % 1440;

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className={`${bar} gap-2.5 pr-3.5 pl-2.5 transition-transform duration-200 hover:scale-[1.02]`} style={barStyle} aria-expanded={open}>
        <span className="grid size-8 place-items-center rounded-[10px]" style={{ background: `linear-gradient(160deg, ${sky.skyTop}, ${sky.skyHorizon})` }}>
          <Glyph className="size-[18px]" style={{ color: night ? "#f4f1ff" : "#fff6cf" }} />
        </span>
        <span className="text-left leading-none">
          <span className="block text-[13.5px] font-semibold">{sky.phase}</span>
          <span className="tabular mt-1 block text-[11.5px]" style={{ color: "var(--color-ink-3)" }}>
            {time} IST{preview ? " · preview" : ""}
          </span>
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97, transition: { duration: 0.15 } }}
            transition={{ duration: 0.3, ease: EASE }}
            className="absolute top-14 right-0 w-[300px] origin-top-right rounded-[20px] p-4"
            style={{ zIndex: "var(--z-popover)", background: "var(--color-s1)", boxShadow: "0 24px 48px -16px oklch(0.2 0.04 250 / 0.4), 0 0 0 1px oklch(0.2 0.03 250 / 0.06)" }}
          >
            <p className="font-display text-[18px] font-bold tracking-[-0.01em]">{sky.phase}</p>
            <p className="mt-1 text-[13px] leading-snug" style={{ color: "var(--color-ink-2)" }}>
              {sky.note}
            </p>
            <div className="mt-4 h-2 rounded-full" style={{ background: "linear-gradient(90deg, #1b2440, #2d3c6b 18%, #f2a36b 26%, #8ec5f2 34%, #6bb3f0 50%, #8ec5f2 66%, #f08a5d 74%, #2d3c6b 82%, #1b2440)" }} />
            <input
              type="range"
              min={0}
              max={1439}
              step={5}
              value={value}
              onChange={(e) => setPreview(Number(e.target.value) - istNow)}
              aria-label="Preview a time of day"
              className="-mt-2 h-2 w-full cursor-pointer appearance-none bg-transparent [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-[#26323c] [&::-webkit-slider-thumb]:shadow-md"
            />
            <div className="tabular mt-1 flex justify-between text-[11px]" style={{ color: "var(--color-ink-3)" }}>
              <span>12 am</span>
              <span>6 am</span>
              <span>12 pm</span>
              <span>6 pm</span>
              <span>12 am</span>
            </div>
            <div className="mt-3 flex items-center justify-between text-[12.5px]" style={{ color: "var(--color-ink-3)" }}>
              <span>Drag to watch the office relight.</span>
              {preview !== 0 && (
                <button onClick={() => setPreview(0)} className="flex items-center gap-1 rounded-[8px] px-2 py-1 font-semibold transition-colors hover:bg-[var(--color-s2)]" style={{ color: "var(--color-ink)" }}>
                  <IconRestart className="size-4" /> Now
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

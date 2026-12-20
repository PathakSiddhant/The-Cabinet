import { motion } from "motion/react";
import { useEffect } from "react";
import { useLive } from "../../lib/live";
import { IconAdd, IconArchive, IconLetter, IconPulse, IconStudy, type Icon } from "../icons";
import { EASE, Kbd } from "../ui";

export type Panel = "brief" | "runs" | "drafts" | "ledger" | "study";

const ITEMS: { id: Exclude<Panel, "brief">; label: string; icon: Icon; key: string }[] = [
  { id: "runs", label: "Runs", icon: IconPulse, key: "R" },
  { id: "drafts", label: "Drafts", icon: IconLetter, key: "D" },
  { id: "ledger", label: "Ledger", icon: IconArchive, key: "L" },
  { id: "study", label: "Study", icon: IconStudy, key: "S" },
];

export function Dock({ panel, onPanel }: { panel: Panel | null; onPanel: (p: Panel | null) => void }) {
  const running = useLive((s) => Object.values(s.runs).filter((r) => r.status === "running" || r.status === "queued").length);
  const needsYou = useLive((s) => Object.values(s.runs).filter((r) => r.status === "waiting").length);
  const drafts = useLive((s) => Number(s.agents.balthazar?.stats.draftsWaiting ?? 0));

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest("input, textarea, select, [contenteditable]")) return;
      const k = e.key.toUpperCase();
      if (k === "N") return onPanel(panel === "brief" ? null : "brief");
      const hit = ITEMS.find((i) => i.key === k);
      if (hit) onPanel(panel === hit.id ? null : hit.id);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [panel, onPanel]);

  const badge: Partial<Record<Panel, { n: number; tone: string }>> = {
    runs: needsYou ? { n: needsYou, tone: "#ef7f61" } : running ? { n: running, tone: "#ffc933" } : undefined,
    drafts: drafts ? { n: drafts, tone: "#2fa39a" } : undefined,
  };

  return (
    <motion.nav
      initial={{ y: 30, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, delay: 0.3, ease: EASE }}
      aria-label="Work"
      className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-[20px] p-1.5 backdrop-blur-md"
      style={{ zIndex: "var(--z-chrome)", background: "color-mix(in oklab, var(--color-s1) 88%, transparent)", boxShadow: "0 16px 40px -16px oklch(0.2 0.04 250 / 0.4), 0 0 0 1px oklch(0.2 0.03 250 / 0.06)" }}
    >
      <button
        onClick={() => onPanel(panel === "brief" ? null : "brief")}
        className="flex h-12 items-center gap-2 rounded-[15px] bg-[#ffc933] pr-3 pl-3.5 text-[14px] font-semibold text-[#2a2100] shadow-[0_1px_0_oklch(1_0_0/0.5)_inset,0_8px_18px_-8px_oklch(0.7_0.15_80/0.8)] transition-[transform,background-color] duration-200 hover:bg-[#ffd452] active:scale-[0.97]"
      >
        <IconAdd className="size-5" />
        New brief
        <span className="ml-1 rounded-[5px] bg-black/10 px-1 font-mono text-[10.5px] leading-[16px]">N</span>
      </button>
      <div className="mx-1 h-7 w-px" style={{ background: "var(--color-line-soft)" }} />
      {ITEMS.map(({ id, label, icon: I, key }) => {
        const active = panel === id;
        const b = badge[id];
        return (
          <button
            key={id}
            onClick={() => onPanel(active ? null : id)}
            aria-pressed={active}
            className="relative flex h-12 flex-col items-center justify-center gap-0.5 rounded-[15px] px-3.5 text-[11.5px] font-semibold transition-colors duration-200"
            style={{ background: active ? "var(--color-s2)" : undefined, color: active ? "var(--color-ink)" : "var(--color-ink-2)" }}
          >
            {active && <motion.span layoutId="dock-active" className="absolute inset-0 rounded-[15px]" style={{ background: "var(--color-s3)" }} transition={{ duration: 0.35, ease: EASE }} />}
            <I className="relative size-[22px]" />
            <span className="relative flex items-center gap-1">
              {label}
              <span className="hidden xl:inline">
                <Kbd>{key}</Kbd>
              </span>
            </span>
            {b && (
              <span className="tabular absolute top-1 right-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10.5px] font-bold text-white ring-2 ring-[var(--color-s1)]" style={{ background: b.tone, color: b.tone === "#ffc933" ? "#2a2100" : "#fff" }}>
                {b.n}
              </span>
            )}
          </button>
        );
      })}
    </motion.nav>
  );
}

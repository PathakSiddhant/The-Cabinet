import { AnimatePresence, motion } from "motion/react";
import type { CabinetEvent } from "../../lib/api";
import { timeIST } from "../../lib/format";
import { useLive } from "../../lib/live";
import { IconBolt, IconCheck, IconChat, IconDanger, IconMagic, IconSearch2, type Icon } from "../icons";
import { EASE } from "../ui";

const KIND: Record<CabinetEvent["type"], { icon: Icon; tone: string }> = {
  stage: { icon: IconBolt, tone: "oklch(0.7 0.15 80)" },
  log: { icon: IconChat, tone: "var(--color-ink-3)" },
  tool: { icon: IconSearch2, tone: "oklch(0.6 0.1 200)" },
  thought: { icon: IconMagic, tone: "oklch(0.6 0.12 300)" },
  warn: { icon: IconDanger, tone: "oklch(0.7 0.15 60)" },
  error: { icon: IconDanger, tone: "oklch(0.6 0.2 27)" },
  result: { icon: IconCheck, tone: "oklch(0.62 0.15 150)" },
};

/** A quiet live feed in the corner: the last few things anyone in the office did. */
export function Wire({ onOpen, hidden }: { onOpen: () => void; hidden: boolean }) {
  const events = useLive((s) => s.events);
  const recent = events.filter((e) => e.type !== "log").slice(-4);
  if (hidden || !recent.length) return null;

  return (
    <button
      onClick={onOpen}
      className="absolute bottom-4 left-4 hidden w-[340px] flex-col gap-1 rounded-[20px] p-2 text-left backdrop-blur-md md:flex"
      style={{ zIndex: "var(--z-chrome)", background: "color-mix(in oklab, var(--color-s1) 82%, transparent)", boxShadow: "0 16px 40px -18px oklch(0.2 0.04 250 / 0.35), 0 0 0 1px oklch(0.2 0.03 250 / 0.05)" }}
      title="Open runs"
    >
      <AnimatePresence initial={false}>
        {recent.map((e) => {
          const k = KIND[e.type];
          return (
            <motion.div
              key={e.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35, ease: EASE }}
              className="flex items-center gap-2.5 rounded-[12px] px-2 py-1.5"
            >
              <k.icon className="size-4 shrink-0" style={{ color: k.tone }} />
              <span className="min-w-0 flex-1 truncate text-[12.5px]">{e.message}</span>
              <span className="tabular shrink-0 text-[11px]" style={{ color: "var(--color-ink-3)" }}>
                {timeIST(e.ts)}
              </span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </button>
  );
}

import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import type { AgentSummary } from "../lib/api";
import { dayIST } from "../lib/format";
import { useLive } from "../lib/live";
import { getHome, onHomeChange, setHome } from "../scene/homes";
import { IconBook, IconBuildings, IconCalendar, IconCheck, IconClock, IconClose, IconCube, IconLetter, IconPen, IconRestart, PERSONA_ICONS, SECTION_ICONS, type Icon } from "./icons";

const EASE = [0.16, 1, 0.3, 1] as const;

const MOOD: Record<string, { label: string; tone: string }> = {
  idle: { label: "Free right now", tone: "oklch(0.68 0.15 150)" },
  working: { label: "Working", tone: "oklch(0.78 0.16 75)" },
  waiting: { label: "Needs you", tone: "oklch(0.72 0.16 55)" },
  error: { label: "Stuck", tone: "oklch(0.62 0.2 27)" },
};

const STATS: { key: string; label: string; icon: Icon }[] = [
  { key: "draftsToday", label: "Written today", icon: IconPen },
  { key: "draftsWaiting", label: "Waiting in Drafts", icon: IconLetter },
  { key: "emailed", label: "Companies reached", icon: IconBuildings },
  { key: "corpus", label: "Your letters studied", icon: IconBook },
];

/** A minister's card. Opens when you click a character in the office. */
export function ProfileCard({ agentId, onClose }: { agentId: string | null; onClose: () => void }) {
  const agent = useLive((s) => (agentId ? s.agents[agentId] : undefined));

  useEffect(() => {
    if (!agentId) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [agentId, onClose]);

  return (
    <AnimatePresence>
      {agentId && agent && (
        <motion.aside
          key={agentId}
          role="dialog"
          aria-label={`${agent.manifest.name}, ${agent.manifest.portfolio}`}
          initial={{ opacity: 0, x: 48, rotate: 1.5 }}
          animate={{ opacity: 1, x: 0, rotate: 0 }}
          exit={{ opacity: 0, x: 48, rotate: 1.5, transition: { duration: 0.25 } }}
          transition={{ duration: 0.55, ease: EASE }}
          className="absolute top-4 right-4 bottom-4 flex w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[26px]"
          style={{
            zIndex: "var(--z-drawer)",
            background: "var(--color-s1)",
            boxShadow: "0 30px 60px -20px oklch(0.2 0.04 250 / 0.45), 0 0 0 1px oklch(0.2 0.03 250 / 0.06)",
          }}
        >
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <Card agent={agent} onClose={onClose} />
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function Card({ agent, onClose }: { agent: AgentSummary; onClose: () => void }) {
  const m = agent.manifest;
  const p = m.persona;
  const { accent, body } = m.character.palette;
  const [home, setHomeState] = useState(() => getHome(m.id));
  useEffect(() => onHomeChange(m.id, setHomeState), [m.id]);

  const station = m.stations.find((s) => s.id === agent.presence.station)?.label;
  const where = agent.presence.mood === "idle" && home ? "hanging out where you left him" : station ? `at the ${station.toLowerCase()}` : "in the office";

  return (
    <>
      <Hero agent={agent} where={where} onClose={onClose} />

      <div className="px-6 pt-5 pb-7">
        {/* Identity */}
        <Reveal i={0}>
          <h2 className="font-display text-[46px] leading-[0.95] font-bold tracking-[-0.035em]">{m.name}</h2>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-[15px] font-semibold" style={{ color: "var(--color-ink)" }}>
              {m.portfolio}
            </span>
            {p && (
              <span className="text-[12.5px]" style={{ color: "var(--color-ink-3)" }}>
                {p.species}
                {p.latin && <i className="ml-1">({p.latin})</i>}
              </span>
            )}
          </div>
          {p?.tagline && <p className="font-display mt-4 text-[19px] leading-[1.3] font-medium tracking-[-0.01em]">{p.tagline}</p>}
        </Reveal>

        {/* In his own words */}
        {p?.bio && (
          <Reveal i={1}>
            <figure className="mt-5 flex items-start gap-3">
              <span className="mt-1 size-11 shrink-0 overflow-hidden rounded-full ring-2 ring-white" style={{ background: accent }}>
                <img src={`/agents/${m.id}.webp`} alt="" className="size-full origin-top scale-[1.7] object-cover object-top" />
              </span>
              <blockquote
                className="relative rounded-[18px] rounded-tl-[6px] px-4 py-3 text-[14.5px] leading-[1.6]"
                style={{ background: `color-mix(in oklab, ${accent} 16%, var(--color-s1))`, color: "var(--color-ink)" }}
              >
                {p.bio}
              </blockquote>
            </figure>
          </Reveal>
        )}

        {/* Live numbers */}
        <Reveal i={2}>
          <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[18px]" style={{ background: "var(--color-line-soft)" }}>
            {STATS.map(({ key, label, icon: I }) => (
              <div key={key} className="flex items-center gap-3 px-4 py-3.5" style={{ background: "var(--color-s1)" }}>
                <I className="size-6 shrink-0" style={{ color: body }} />
                <div className="min-w-0">
                  <dd className="tabular text-[24px] leading-none font-semibold tracking-[-0.02em]">
                    <NumberFlow value={Number(agent.stats[key] ?? 0)} />
                  </dd>
                  <dt className="mt-1 truncate text-[12px]" style={{ color: "var(--color-ink-3)" }}>
                    {label}
                  </dt>
                </div>
              </div>
            ))}
          </dl>
        </Reveal>

        {p && (
          <>
            {/* Superpowers */}
            <Reveal i={3}>
              <Heading>Superpowers</Heading>
              <ul className="space-y-1.5">
                {p.superpowers.map((s) => {
                  const I = PERSONA_ICONS[s.icon];
                  return (
                    <li key={s.text} className="flex items-center gap-3 rounded-[14px] px-2 py-1.5 transition-colors hover:bg-[var(--color-s2)]">
                      <span className="grid size-10 shrink-0 place-items-center rounded-[12px]" style={{ background: `color-mix(in oklab, ${accent} 20%, var(--color-s1))` }}>
                        {I && <I className="size-6" />}
                      </span>
                      <span className="text-[14px] font-medium">{s.text}</span>
                    </li>
                  );
                })}
              </ul>
            </Reveal>

            {/* Loves and can't stand */}
            <Reveal i={4}>
              <div className="mt-7 grid grid-cols-2 gap-3">
                <TasteList icon={SECTION_ICONS.loves} title="Loves" items={p.loves} tint="oklch(0.66 0.15 150)" />
                <TasteList icon={SECTION_ICONS.hates} title="Can't stand" items={p.hates} tint="oklch(0.64 0.18 30)" />
              </div>
            </Reveal>

            {/* Quirks */}
            <Reveal i={5}>
              <Heading icon={SECTION_ICONS.quirks}>Quirks</Heading>
              <ol className="space-y-2">
                {p.quirks.map((q, i) => (
                  <li key={q} className="flex gap-3 text-[14px]" style={{ color: "var(--color-ink-2)" }}>
                    <span className="font-display tabular mt-px w-5 shrink-0 text-[13px] font-bold" style={{ color: body }}>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    {q}
                  </li>
                ))}
              </ol>
            </Reveal>

            {/* Toolbelt */}
            <Reveal i={6}>
              <Heading icon={SECTION_ICONS.tools}>Toolbelt</Heading>
              <div className="grid grid-cols-3 gap-2">
                {p.tools.map((t) => {
                  const I = PERSONA_ICONS[t.icon];
                  return (
                    <div
                      key={t.text}
                      className="flex flex-col items-start gap-2 rounded-[14px] border p-3 transition-[transform,border-color] duration-300 ease-[var(--ease-out-quart)] hover:-translate-y-0.5"
                      style={{ borderColor: "var(--color-line-soft)" }}
                    >
                      {I && <I className="size-6" style={{ color: "var(--color-ink-2)" }} />}
                      <span className="text-[12.5px] leading-tight font-medium">{t.text}</span>
                    </div>
                  );
                })}
              </div>
            </Reveal>

            {/* House rules */}
            <Reveal i={7}>
              <Heading icon={SECTION_ICONS.rules}>House rules</Heading>
              <ul className="overflow-hidden rounded-[16px]" style={{ background: "color-mix(in oklab, oklch(0.62 0.2 27) 8%, var(--color-s1))" }}>
                {p.boundaries.map((b, i) => (
                  <li key={b} className="px-4 py-3 text-[14px] font-medium" style={{ borderTop: i ? "1px solid color-mix(in oklab, oklch(0.62 0.2 27) 14%, transparent)" : undefined }}>
                    {b}
                  </li>
                ))}
              </ul>
            </Reveal>
          </>
        )}

        {/* Readiness */}
        {agent.readiness.length > 0 && (
          <Reveal i={8}>
            <Readiness agent={agent} />
          </Reveal>
        )}

        {/* Footer */}
        <Reveal i={9}>
          <div className="mt-8 space-y-2 border-t pt-5 text-[12.5px]" style={{ borderColor: "var(--color-line-soft)", color: "var(--color-ink-3)" }}>
            {p?.joined && (
              <p className="flex items-center gap-2">
                <IconCalendar className="size-4 shrink-0" />
                Joined the Cabinet on {dayIST(p.joined + "T12:00:00+05:30")}
              </p>
            )}
            {p?.characterSource && (
              <p className="flex items-center gap-2">
                <IconCube className="size-4 shrink-0" />
                {p.characterSource}
              </p>
            )}
          </div>
          {home && (
            <button
              onClick={() => setHome(m.id, null)}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-[14px] border py-2.5 text-[13.5px] font-semibold transition-colors hover:bg-[var(--color-s2)]"
              style={{ borderColor: "var(--color-line)" }}
            >
              <IconRestart className="size-[18px]" />
              Send him back to his perch
            </button>
          )}
        </Reveal>
      </div>
    </>
  );
}

/** The portrait on the minister's colours. Tilts towards the pointer with a foil sheen. */
function Hero({ agent, where, onClose }: { agent: AgentSummary; where: string; onClose: () => void }) {
  const m = agent.manifest;
  const { accent, detail } = m.character.palette;
  const mood = MOOD[agent.presence.mood] ?? MOOD.idle;
  const reduce = useReducedMotion();

  const px = useMotionValue(0.5);
  const py = useMotionValue(0.35);
  const rx = useSpring(useTransform(py, [0, 1], [7, -7]), { stiffness: 160, damping: 18 });
  const ry = useSpring(useTransform(px, [0, 1], [-9, 9]), { stiffness: 160, damping: 18 });
  const ix = useSpring(useTransform(px, [0, 1], [10, -10]), { stiffness: 120, damping: 20 });
  const sx = useTransform(px, (v) => `${v * 100}%`);
  const sy = useTransform(py, (v) => `${v * 100}%`);
  const sheen = useMotionTemplate`${sx}`;
  const sheenY = useMotionTemplate`${sy}`;

  return (
    <div className="relative px-3 pt-3" style={{ perspective: 900 }}>
      <motion.div
        onPointerMove={(e) => {
          if (reduce) return;
          const r = e.currentTarget.getBoundingClientRect();
          px.set((e.clientX - r.left) / r.width);
          py.set((e.clientY - r.top) / r.height);
        }}
        onPointerLeave={() => {
          px.set(0.5);
          py.set(0.35);
        }}
        style={{
          rotateX: reduce ? 0 : rx,
          rotateY: reduce ? 0 : ry,
          background: `radial-gradient(120% 90% at 50% 100%, color-mix(in oklab, ${accent} 70%, white) 0%, ${accent} 45%, color-mix(in oklab, ${accent} 50%, ${detail}) 100%)`,
          ["--sx" as string]: sheen,
          ["--sy" as string]: sheenY,
        }}
        className="relative h-[300px] overflow-hidden rounded-[20px] [transform-style:preserve-3d]"
      >
        <div className="card-rays" aria-hidden />
        <div className="card-grain" aria-hidden />
        <motion.img
          src={`/agents/${m.id}.webp`}
          alt={`${m.name}, ${m.persona?.species ?? m.character.species}`}
          width={768}
          height={768}
          draggable={false}
          initial={{ y: 40, opacity: 0, scale: 0.92 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, delay: 0.1, ease: EASE }}
          style={{ x: reduce ? 0 : ix }}
          className="absolute -bottom-4 left-0 right-0 mx-auto h-[300px] w-auto drop-shadow-[0_22px_24px_oklch(0.25_0.06_60_/_0.35)]"
        />
        <div className="card-sheen" aria-hidden />

        {/* Seat badge */}
        <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-white/90 py-1 pr-3 pl-1 text-[#26323c] shadow-sm">
          <span className="font-display tabular grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[12px] font-bold text-white" style={{ background: "#26323c" }}>
            {String(m.persona?.seat ?? 1).padStart(2, "0")}
          </span>
          <span className="text-[12px] font-semibold">Cabinet seat</span>
        </div>

        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 grid size-9 place-items-center rounded-full bg-white/90 text-[#26323c] shadow-sm transition-transform duration-200 hover:scale-105 active:scale-95"
        >
          <IconClose className="size-[18px]" />
        </button>

        {/* Status */}
        <div className="absolute bottom-3 left-3 flex max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-full bg-white/92 py-1.5 pr-3.5 pl-2.5 text-[12.5px] text-[#26323c] shadow-sm backdrop-blur-sm">
          <span className={`size-2.5 shrink-0 rounded-full ${agent.presence.mood === "working" ? "live-dot" : ""}`} style={{ background: mood.tone }} />
          <span className="font-semibold">{mood.label}</span>
          <span className="truncate opacity-70">{agent.presence.mood === "idle" ? where : agent.presence.activity}</span>
        </div>
      </motion.div>
    </div>
  );
}

function Readiness({ agent }: { agent: AgentSummary }) {
  const done = agent.readiness.filter((r) => r.ok).length;
  const total = agent.readiness.length;
  const R = 17;
  const C = 2 * Math.PI * R;
  return (
    <section className="mt-8">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold">
          <SECTION_ICONS.ready className="size-5" />
          {done === total ? "Ready for work" : "Before his first shift"}
        </h3>
        <div className="relative size-11">
          <svg viewBox="0 0 44 44" className="size-11 -rotate-90">
            <circle cx="22" cy="22" r={R} fill="none" stroke="var(--color-line-soft)" strokeWidth="4" />
            <motion.circle
              cx="22"
              cy="22"
              r={R}
              fill="none"
              stroke="oklch(0.66 0.15 150)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={C}
              initial={{ strokeDashoffset: C }}
              animate={{ strokeDashoffset: C * (1 - done / total) }}
              transition={{ duration: 1, delay: 0.4, ease: EASE }}
            />
          </svg>
          <span className="tabular absolute inset-0 grid place-items-center text-[11.5px] font-bold">
            {done}/{total}
          </span>
        </div>
      </div>
      <ul className="space-y-1">
        {agent.readiness.map((r) => (
          <li key={r.id} className="flex gap-3 rounded-[12px] px-2 py-2">
            {r.ok ? <IconCheck className="mt-0.5 size-5 shrink-0" style={{ color: "oklch(0.62 0.15 150)" }} /> : <IconClock className="mt-0.5 size-5 shrink-0" style={{ color: "var(--color-ink-3)" }} />}
            <span className="min-w-0 text-[14px]">
              <span className={r.ok ? "" : "font-medium"}>{r.label}</span>
              {r.hint && !r.ok && (
                <span className="block truncate text-[12.5px]" style={{ color: "var(--color-ink-3)" }}>
                  {r.hint.replace(/`/g, "")}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TasteList({ icon: I, title, items, tint }: { icon: Icon; title: string; items: string[]; tint: string }) {
  return (
    <div className="rounded-[16px] p-3.5" style={{ background: `color-mix(in oklab, ${tint} 9%, var(--color-s1))` }}>
      <h3 className="mb-2 flex items-center gap-1.5 text-[13.5px] font-semibold">
        <I className="size-[18px]" />
        {title}
      </h3>
      <ul className="space-y-1.5">
        {items.map((t) => (
          <li key={t} className="text-[13px] leading-snug" style={{ color: "var(--color-ink-2)" }}>
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Heading({ icon: I, children }: { icon?: Icon; children: ReactNode }) {
  return (
    <h3 className="mt-8 mb-3 flex items-center gap-2 text-[15px] font-semibold">
      {I && <I className="size-5" />}
      {children}
    </h3>
  );
}

function Reveal({ i, children }: { i: number; children: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.15 + i * 0.05, ease: EASE }}>
      {children}
    </motion.div>
  );
}

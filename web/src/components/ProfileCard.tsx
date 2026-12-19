import { ArrowCounterClockwise, CheckCircle, Circle, HandGrabbing, ProhibitInset, Sparkle, Toolbox, X } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import type { AgentSummary } from "../lib/api";
import { dayIST } from "../lib/format";
import { useLive } from "../lib/live";
import { getHome, setHome } from "../scene/homes";

const MOOD: Record<string, { label: string; tone: string }> = {
  idle: { label: "Free right now", tone: "var(--color-ok)" },
  working: { label: "Working", tone: "var(--color-myna-strong)" },
  waiting: { label: "Needs you", tone: "var(--color-warn)" },
  error: { label: "Hit a problem", tone: "var(--color-err)" },
};

const STAT_LABEL: Record<string, string> = {
  draftsToday: "Written today",
  draftsWaiting: "Drafts waiting",
  emailed: "Companies emailed",
  corpus: "Letters studied",
};

/** A minister's profile, like a team page. Opens when you click a character in the office. */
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
          initial={{ opacity: 0, x: 40, scale: 0.98 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: 40, scale: 0.98 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="panel absolute top-4 right-4 bottom-4 flex w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[var(--radius-panel)]"
          style={{ zIndex: "var(--z-drawer)" }}
        >
          <Profile agent={agent} onClose={onClose} />
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function Profile({ agent, onClose }: { agent: AgentSummary; onClose: () => void }) {
  const { manifest: m, presence } = agent;
  const p = m.persona;
  const { body, accent, detail } = m.character.palette;
  const mood = MOOD[presence.mood] ?? MOOD.idle;
  const stats = Object.entries(agent.stats).filter(([k, v]) => STAT_LABEL[k] && v !== null);
  const hasHome = !!getHome(m.id);

  return (
    <>
      {/* Portrait on the minister's own colours */}
      <div className="relative h-[260px] shrink-0 overflow-hidden" style={{ background: `linear-gradient(160deg, ${accent} 0%, color-mix(in oklch, ${accent} 55%, ${detail}) 100%)` }}>
        <div aria-hidden className="absolute -right-16 -bottom-24 size-72 rounded-full opacity-30" style={{ background: detail }} />
        <div aria-hidden className="absolute -top-20 -left-10 size-56 rounded-full opacity-25" style={{ background: "#ffffff" }} />
        <motion.img
          src={`/agents/${m.id}.webp`}
          alt={`Portrait of ${m.name}`}
          width={768}
          height={768}
          initial={{ y: 24, opacity: 0, rotate: -3 }}
          animate={{ y: 0, opacity: 1, rotate: 0 }}
          transition={{ duration: 0.7, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="absolute bottom-[-18px] left-1/2 h-[270px] w-auto -translate-x-1/2 drop-shadow-[0_18px_22px_rgba(40,30,10,0.28)]"
          draggable={false}
        />
        <button
          onClick={onClose}
          aria-label="Close profile"
          className="absolute top-3 right-3 grid size-8 place-items-center rounded-full bg-white/80 text-[#2b3a45] transition-colors hover:bg-white"
        >
          <X size={16} weight="bold" />
        </button>
        <div className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-white/85 py-1 pr-2.5 pl-2 text-[12px] font-medium text-[#2b3a45]">
          <span className={presence.mood === "working" ? "live-dot size-2 rounded-full" : "size-2 rounded-full"} style={{ background: mood.tone }} />
          {mood.label}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-6">
        <h2 className="text-[28px] leading-none font-semibold tracking-[-0.02em]">{m.name}</h2>
        <p className="mt-1.5 text-[14px] font-medium" style={{ color: "var(--color-ink-2)" }}>
          {m.portfolio}
        </p>
        {p?.tagline && <p className="mt-3 text-[15px] leading-snug">{p.tagline}.</p>}

        {presence.mood !== "idle" && (
          <div className="mt-4 rounded-[var(--radius-ctl)] px-3 py-2 text-[13px]" style={{ background: "var(--color-s2)" }}>
            <span style={{ color: "var(--color-ink-3)" }}>Right now: </span>
            {presence.activity}
          </div>
        )}

        {stats.length > 0 && (
          <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-3">
            {stats.map(([k, v]) => (
              <div key={k}>
                <dt className="text-[12px]" style={{ color: "var(--color-ink-3)" }}>
                  {STAT_LABEL[k]}
                </dt>
                <dd className="tabular text-[20px] leading-tight font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        )}

        {p?.bio && (
          <p className="mt-5 text-[14px] leading-relaxed" style={{ color: "var(--color-ink-2)" }}>
            {p.bio}
          </p>
        )}

        {p && (
          <>
            <Section icon={<Sparkle size={15} weight="fill" />} title="Good at" tint={accent}>
              <div className="flex flex-wrap gap-1.5">
                {p.traits.map((t) => (
                  <span key={t} className="rounded-full px-2.5 py-1 text-[12.5px] font-medium" style={{ background: `color-mix(in oklch, ${accent} 22%, transparent)` }}>
                    {t}
                  </span>
                ))}
              </div>
            </Section>

            <Section icon={<HandGrabbing size={15} weight="fill" />} title="Quirks" tint={body}>
              <ul className="space-y-1.5 text-[13.5px]" style={{ color: "var(--color-ink-2)" }}>
                {p.quirks.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </Section>

            <Section icon={<Toolbox size={15} weight="fill" />} title="Works with" tint={detail}>
              <div className="flex flex-wrap gap-1.5">
                {p.tools.map((t) => (
                  <span key={t} className="rounded-[var(--radius-ctl)] border px-2 py-0.5 text-[12.5px]" style={{ borderColor: "var(--color-line)" }}>
                    {t}
                  </span>
                ))}
              </div>
            </Section>

            <Section icon={<ProhibitInset size={15} weight="fill" />} title="Will never" tint="var(--color-err)">
              <ul className="space-y-1.5 text-[13.5px]">
                {p.boundaries.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </Section>
          </>
        )}

        {agent.readiness.length > 0 && (
          <Section icon={<CheckCircle size={15} weight="fill" />} title="Ready to work?" tint="var(--color-ok)">
            <ul className="space-y-2 text-[13.5px]">
              {agent.readiness.map((r) => (
                <li key={r.id} className="flex gap-2">
                  {r.ok ? <CheckCircle size={17} weight="fill" className="mt-px shrink-0" style={{ color: "var(--color-ok)" }} /> : <Circle size={17} className="mt-px shrink-0" style={{ color: "var(--color-ink-3)" }} />}
                  <span>
                    {r.label}
                    {!r.ok && r.hint && (
                      <span className="block text-[12.5px]" style={{ color: "var(--color-ink-3)" }}>
                        {r.hint}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <div className="mt-6 flex items-center justify-between gap-3 border-t pt-4 text-[12px]" style={{ borderColor: "var(--color-line-soft)", color: "var(--color-ink-3)" }}>
          <span>
            {p?.joined ? `Joined ${dayIST(p.joined + "T12:00:00+05:30")}` : ""}
            {p?.characterSource ? ` · ${p.characterSource}` : ""}
          </span>
          {hasHome && (
            <button
              onClick={() => setHome(m.id, null)}
              className="flex shrink-0 items-center gap-1 rounded-[var(--radius-ctl)] px-2 py-1 font-medium transition-colors hover:bg-[var(--color-s2)]"
              style={{ color: "var(--color-ink-2)" }}
              title="Send him back to his usual perch"
            >
              <ArrowCounterClockwise size={13} weight="bold" />
              Back to his perch
            </button>
          )}
        </div>
      </div>
    </>
  );
}

function Section({ icon, title, tint, children }: { icon: React.ReactNode; title: string; tint: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold">
        <span style={{ color: tint }}>{icon}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api, type CabinetEvent, type Run } from "../../lib/api";
import { ago, duration, timeIST } from "../../lib/format";
import { onLiveEvent, refreshRuns, useLive } from "../../lib/live";
import { IconArrowUpRight, IconBolt, IconCheck, IconChat, IconDanger, IconLetter, IconMagic, IconPulse, IconRefresh, IconSearch2, IconStop, type Icon } from "../icons";
import { Button, EASE, Empty, Sheet, StatusPill } from "../ui";

const STUDY_STAGES = [
  { id: "collect", label: "Find" },
  { id: "read", label: "Read" },
  { id: "distill", label: "Learn" },
  { id: "report", label: "Report" },
];

const EVENT_ICON: Record<CabinetEvent["type"], { icon: Icon; tone: string }> = {
  stage: { icon: IconBolt, tone: "oklch(0.7 0.15 80)" },
  log: { icon: IconChat, tone: "var(--color-ink-3)" },
  tool: { icon: IconSearch2, tone: "oklch(0.58 0.1 200)" },
  thought: { icon: IconMagic, tone: "oklch(0.58 0.12 300)" },
  warn: { icon: IconDanger, tone: "oklch(0.68 0.15 60)" },
  error: { icon: IconDanger, tone: "oklch(0.6 0.2 27)" },
  result: { icon: IconCheck, tone: "oklch(0.6 0.15 150)" },
};

/** Everything the ministers are doing or did, with the full trail of each run. */
export function RunsSheet({ open, onClose, onOpenDraft }: { open: boolean; onClose: () => void; onOpenDraft: () => void }) {
  const runsMap = useLive((s) => s.runs);
  const runs = useMemo(() => Object.values(runsMap).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [runsMap]);
  const [selected, setSelected] = useState<string | null>(null);
  const run = selected ? runsMap[selected] : null;

  useEffect(() => {
    if (!open) setSelected(null);
  }, [open]);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={run ? run.title.replace(/^Outreach: /, "") : "Runs"}
      subtitle={run ? (run.kind === "study" ? "Studying your sent mail" : "Outreach") : runs.length ? `${runs.length} so far` : "Nothing yet"}
      icon={IconPulse}
      width={480}
      actions={
        run && (
          <button onClick={() => setSelected(null)} className="h-9 rounded-full px-3 text-[13px] font-semibold transition-colors hover:bg-[var(--color-s2)]">
            All runs
          </button>
        )
      }
    >
      {run ? (
        <RunDetail run={run} onOpenDraft={onOpenDraft} />
      ) : runs.length === 0 ? (
        <Empty icon={IconPulse} title="No runs yet">
          Give Balthazar a brief and every step he takes shows up here, live.
        </Empty>
      ) : (
        <ul className="space-y-1">
          {runs.map((r, i) => (
            <motion.li key={r.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: Math.min(i, 10) * 0.025, ease: EASE }}>
              <button onClick={() => setSelected(r.id)} className="flex w-full items-center gap-3 rounded-[14px] px-3 py-3 text-left transition-colors hover:bg-[var(--color-s2)]">
                <span className="grid size-10 shrink-0 place-items-center rounded-[12px]" style={{ background: "var(--color-s2)" }}>
                  {r.kind === "study" ? <IconMagic className="size-5" /> : <IconLetter className="size-5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{r.title.replace(/^Outreach: /, "")}</span>
                  <span className="block truncate text-[12.5px]" style={{ color: "var(--color-ink-3)" }}>
                    {r.status === "running" && r.stage ? `On ${r.stage}` : r.error ? r.error : ago(r.createdAt)}
                  </span>
                </span>
                <StatusPill status={r.status} />
              </button>
            </motion.li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

function RunDetail({ run, onOpenDraft }: { run: Run; onOpenDraft: () => void }) {
  const stagesOutreach = useLive((s) => s.agents[run.agentId]?.manifest.stages);
  const stages = run.kind === "study" ? STUDY_STAGES : (stagesOutreach ?? []);
  const [events, setEvents] = useState<CabinetEvent[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api.run(run.id).then((d) => alive && setEvents(d.events));
    const off = onLiveEvent((e) => e.runId === run.id && setEvents((xs) => (xs.some((x) => x.id === e.id) ? xs : [...xs, e])));
    return () => {
      alive = false;
      off();
    };
  }, [run.id]);

  const seen = new Set(events.filter((e) => e.type === "stage").map((e) => e.stage));
  const current = run.stage;
  const finished = ["done", "failed", "cancelled", "waiting", "skipped"].includes(run.status);

  async function act(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try {
      await fn();
      await refreshRuns();
      toast.success(ok);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StatusPill status={run.status} />
        <span className="text-[12.5px]" style={{ color: "var(--color-ink-3)" }}>
          Started {timeIST(run.startedAt ?? run.createdAt)} IST
          {run.startedAt && ` · ${duration(run.startedAt, run.finishedAt)}`}
        </span>
      </div>

      {/* Stage rail */}
      <ol className="mb-5 flex gap-1">
        {stages.map((s) => {
          const isCurrent = !finished && current === s.id;
          const done = seen.has(s.id) && !isCurrent;
          return (
            <li key={s.id} className="min-w-0 flex-1">
              <div className="relative h-1.5 overflow-hidden rounded-full" style={{ background: "var(--color-line-soft)" }}>
                {(done || isCurrent) && (
                  <motion.div
                    className={`absolute inset-0 rounded-full ${isCurrent ? "sweep" : ""}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    style={{ originX: 0, background: run.status === "failed" && current === s.id ? "oklch(0.6 0.2 27)" : isCurrent ? "#ffc933" : "oklch(0.68 0.14 150)" }}
                    transition={{ duration: 0.5, ease: EASE }}
                  />
                )}
              </div>
              <span className="mt-1.5 block truncate text-[11.5px] font-semibold" style={{ color: done || isCurrent ? "var(--color-ink)" : "var(--color-ink-3)" }}>
                {s.label}
              </span>
            </li>
          );
        })}
      </ol>

      {run.status === "waiting" && (
        <div className="mb-4 rounded-[16px] p-4" style={{ background: "color-mix(in oklab, oklch(0.75 0.15 70) 14%, var(--color-s1))" }}>
          <p className="text-[14px] font-semibold">He thinks you've written to them before.</p>
          <p className="mt-1 text-[13px] leading-snug" style={{ color: "var(--color-ink-2)" }}>
            Check the trail below. If you still want a letter, he'll write it anyway.
          </p>
          <Button tone="dark" className="mt-3" busy={busy} icon={IconLetter} onClick={() => act(() => api.balthazar.retry(run.id, true), "Writing it anyway")}>
            Write it anyway
          </Button>
        </div>
      )}

      <div className="mb-5 flex flex-wrap gap-2">
        {run.status === "done" && run.kind === "outreach" && (
          <Button tone="primary" icon={IconArrowUpRight} onClick={onOpenDraft}>
            See the draft
          </Button>
        )}
        {(run.status === "running" || run.status === "queued") && (
          <Button icon={IconStop} busy={busy} onClick={() => act(() => api.cancelRun(run.id), "Stopped")}>
            Stop
          </Button>
        )}
        {run.status === "failed" && run.kind === "outreach" && (
          <Button icon={IconRefresh} busy={busy} onClick={() => act(() => api.balthazar.retry(run.id), "Trying again")}>
            Try again
          </Button>
        )}
      </div>

      {/* Trail */}
      <h3 className="mb-2 text-[13px] font-semibold">What he did</h3>
      {events.length === 0 ? (
        <p className="text-[13px]" style={{ color: "var(--color-ink-3)" }}>
          Waiting for the first step.
        </p>
      ) : (
        <ol className="relative space-y-0.5 before:absolute before:top-2 before:bottom-2 before:left-[13px] before:w-px before:bg-[var(--color-line-soft)]">
          {events.map((e) => {
            const k = EVENT_ICON[e.type];
            const big = e.type === "stage" || e.type === "result" || e.type === "error";
            return (
              <motion.li key={e.id} initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, ease: EASE }} className="relative flex gap-3 py-1.5">
                <span className="relative z-10 grid size-[27px] shrink-0 place-items-center rounded-full" style={{ background: "var(--color-s1)", boxShadow: "0 0 0 1px var(--color-line-soft)" }}>
                  <k.icon className="size-[15px]" style={{ color: k.tone }} />
                </span>
                <span className="min-w-0 flex-1 pt-0.5">
                  <span className={`block text-[13px] leading-snug ${big ? "font-semibold" : ""}`} style={{ color: e.type === "error" ? "oklch(0.55 0.2 27)" : big ? "var(--color-ink)" : "var(--color-ink-2)" }}>
                    {e.message}
                  </span>
                </span>
                <span className="tabular shrink-0 pt-1 text-[11px]" style={{ color: "var(--color-ink-3)" }}>
                  {timeIST(e.ts)}
                </span>
              </motion.li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

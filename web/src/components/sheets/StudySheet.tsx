import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, type OutreachOverview } from "../../lib/api";
import { dateTimeIST } from "../../lib/format";
import { refreshRuns, useLive } from "../../lib/live";
import { IconBook, IconDoc, IconMagic, IconStudy } from "../icons";
import { Button, Empty, Sheet } from "../ui";

/** How Balthazar learns your voice: from the outreach you already sent, read only. */
export function StudySheet({ open, onClose, onRuns, onSettings }: { open: boolean; onClose: () => void; onRuns: () => void; onSettings: () => void }) {
  const revision = useLive((s) => s.revision);
  const gmail = useLive((s) => s.system?.google.connected);
  const studying = useLive((s) => Object.values(s.runs).some((r) => r.kind === "study" && (r.status === "running" || r.status === "queued")));
  const [o, setO] = useState<OutreachOverview | null>(null);
  const [busy, setBusy] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const load = useCallback(() => api.balthazar.overview().then(setO), []);
  useEffect(() => {
    if (open) load().catch(() => {});
  }, [open, revision, load]);

  async function study() {
    setBusy(true);
    try {
      await api.balthazar.study();
      await refreshRuns();
      toast.success("Balthazar is reading your sent mail", { description: "Read only. He doesn't change or send anything." });
      onRuns();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const label = o?.profile.studyLabel ?? "Applied";

  return (
    <Sheet open={open} onClose={onClose} title="Study" subtitle="How he learns to write like you" icon={IconStudy} width={500}>
      <div className="rounded-[18px] p-4" style={{ background: "var(--color-s2)" }}>
        <p className="text-[14px] leading-relaxed">
          Balthazar reads the emails you sent with the <b>{label}</b> label, notes what worked, and writes himself a style guide. He also adds every company you wrote to into the ledger.
        </p>
        <p className="mt-2 text-[12.5px]" style={{ color: "var(--color-ink-3)" }}>
          Read only. Nothing in your Gmail is changed, moved or sent.
        </p>
        <div className="mt-4">
          {gmail ? (
            <Button tone="primary" icon={IconMagic} busy={busy || studying} onClick={study}>
              {studying ? "Studying now" : o?.study ? "Study again" : "Study my sent mail"}
            </Button>
          ) : (
            <Button tone="dark" onClick={onSettings}>
              Connect Gmail first
            </Button>
          )}
        </div>
      </div>

      {!o?.study ? (
        <Empty icon={IconBook} title="Nothing studied yet">
          Once he has read your sent outreach, what he learned shows up here.
        </Empty>
      ) : (
        <>
          <p className="mt-5 text-[12.5px]" style={{ color: "var(--color-ink-3)" }}>
            Last studied {dateTimeIST(o.study.at)} IST, from {o.study.emails} emails.
          </p>
          {o.study.observations.length > 0 && (
            <>
              <h3 className="mt-5 mb-2 text-[15px] font-semibold">What he noticed</h3>
              <ul className="space-y-2">
                {o.study.observations.map((x, i) => (
                  <li key={i} className="flex gap-3 text-[14px] leading-snug">
                    <span className="font-display tabular w-5 shrink-0 text-[13px] font-bold" style={{ color: "#9a6440" }}>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    {x}
                  </li>
                ))}
              </ul>
            </>
          )}
          {o.styleGuide && (
            <div className="mt-6">
              <button onClick={() => setShowGuide((s) => !s)} className="flex items-center gap-2 text-[14px] font-semibold">
                <IconDoc className="size-5" />
                {showGuide ? "Hide his style guide" : "Read his style guide"}
              </button>
              {showGuide && (
                <pre className="mt-3 max-h-[50vh] overflow-auto rounded-[16px] p-4 font-sans text-[13px] leading-relaxed whitespace-pre-wrap" style={{ background: "var(--color-paper)", color: "var(--color-paper-ink)", boxShadow: "0 0 0 1px var(--color-line-soft)" }}>
                  {o.styleGuide}
                </pre>
              )}
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}

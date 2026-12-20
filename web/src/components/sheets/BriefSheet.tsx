import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../../lib/api";
import { refreshRuns, useLive } from "../../lib/live";
import { IconAdd, IconBuildings, IconDanger, IconLink, IconPlay, IconTrash, IconUser } from "../icons";
import { Button, EASE, Field, inputClass, Sheet } from "../ui";

type Row = { key: number; company: string; website: string; contactsRaw: string; notes: string; showNotes: boolean };
const blank = (key: number): Row => ({ key, company: "", website: "", contactsRaw: "", notes: "", showNotes: false });

// Same pattern the server uses, so the chips match what Balthazar will see.
const EMAIL = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
function contacts(raw: string) {
  const out = new Map<string, string>();
  const lines = raw.split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const m of line.matchAll(EMAIL)) {
      const email = m[0].toLowerCase().replace(/\.$/, "");
      if (out.has(email)) continue;
      let ctx = line.replace(m[0], "").replace(/[|,;\t<>()]+/g, " ").replace(/\s+/g, " ").trim();
      if (ctx.length < 3) ctx = (lines[i - 1] ?? "").trim();
      out.set(email, ctx);
    }
  });
  return [...out.entries()].map(([email, context]) => ({ email, context }));
}

/** Hand Balthazar a day's companies. He researches, writes and files each one as a Gmail draft. */
export function BriefSheet({ open, onClose, onStarted, onSettings }: { open: boolean; onClose: () => void; onStarted: () => void; onSettings: () => void }) {
  const [rows, setRows] = useState<Row[]>([blank(1)]);
  const [busy, setBusy] = useState(false);
  const gmail = useLive((s) => s.system?.google.connected);

  const parsed = useMemo(() => rows.map((r) => contacts(r.contactsRaw)), [rows]);
  const ready = rows.every((r, i) => r.company.trim() && parsed[i].length > 0);
  const patch = (key: number, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  async function submit() {
    setBusy(true);
    try {
      const { runs } = await api.balthazar.briefs(rows.map(({ company, website, contactsRaw, notes }) => ({ company: company.trim(), website: website.trim(), contactsRaw, notes: notes.trim() })));
      await refreshRuns();
      toast.success(runs.length === 1 ? `Balthazar is on ${rows[0].company.trim()}` : `Balthazar is on ${runs.length} companies`, { description: "Watch him work, or come back when the drafts are ready." });
      setRows([blank(Date.now())]);
      onStarted();
    } catch (e) {
      toast.error("He couldn't take that brief", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="New brief" subtitle="Companies for Balthazar to write to today" icon={IconBuildings} width={480}>
      {gmail === false && (
        <div className="mb-4 flex items-start gap-3 rounded-[16px] p-3.5 text-[13px]" style={{ background: "color-mix(in oklab, oklch(0.75 0.15 70) 14%, var(--color-s1))" }}>
          <IconDanger className="mt-0.5 size-5 shrink-0" style={{ color: "oklch(0.62 0.15 60)" }} />
          <p className="leading-snug">
            Gmail isn't connected yet, so he can research and write but can't file the draft.{" "}
            <button onClick={onSettings} className="font-semibold underline underline-offset-2">
              Connect it in Settings
            </button>
          </p>
        </div>
      )}

      <div className="space-y-3">
        <AnimatePresence initial={false}>
          {rows.map((r, i) => (
            <motion.div
              key={r.key}
              layout
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0, marginTop: 0 }}
              transition={{ duration: 0.35, ease: EASE }}
              className="rounded-[18px] border p-4"
              style={{ borderColor: "var(--color-line-soft)" }}
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="font-display tabular text-[13px] font-bold" style={{ color: "var(--color-ink-3)" }}>
                  Company {String(i + 1).padStart(2, "0")}
                </span>
                {rows.length > 1 && (
                  <button onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} aria-label="Remove company" className="grid size-8 place-items-center rounded-full transition-colors hover:bg-[var(--color-s2)]">
                    <IconTrash className="size-[17px]" style={{ color: "var(--color-ink-3)" }} />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-[1.2fr_1fr] gap-2.5">
                <Field label="Company">
                  <input className={inputClass} value={r.company} onChange={(e) => patch(r.key, { company: e.target.value })} placeholder="Company name" autoFocus={i === rows.length - 1 && open} />
                </Field>
                <Field label="Website" hint="optional">
                  <div className="relative">
                    <IconLink className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" style={{ color: "var(--color-ink-3)" }} />
                    <input className={`${inputClass} pl-9`} value={r.website} onChange={(e) => patch(r.key, { website: e.target.value })} placeholder="company.com" />
                  </div>
                </Field>
              </div>
              <div className="mt-3">
                <Field label="People to reach" hint="paste from Apollo, any format">
                  <textarea
                    className={`${inputClass} min-h-[92px] resize-y font-mono text-[12.5px] leading-relaxed`}
                    value={r.contactsRaw}
                    onChange={(e) => patch(r.key, { contactsRaw: e.target.value })}
                    placeholder={"Name, title, email\nOne person per line works best"}
                  />
                </Field>
                {parsed[i].length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {parsed[i].map((c) => (
                      <span key={c.email} title={c.context} className="inline-flex max-w-full items-center gap-1.5 rounded-full py-1 pr-2.5 pl-1.5 text-[12px]" style={{ background: "var(--color-s2)" }}>
                        <IconUser className="size-4 shrink-0" style={{ color: "var(--color-ink-3)" }} />
                        <span className="truncate font-medium">{c.email}</span>
                        {c.context && (
                          <span className="hidden truncate sm:inline" style={{ color: "var(--color-ink-3)" }}>
                            {c.context.slice(0, 28)}
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {r.showNotes ? (
                <div className="mt-3">
                  <Field label="A note for him" hint="optional">
                    <textarea className={`${inputClass} min-h-[64px] resize-y`} value={r.notes} onChange={(e) => patch(r.key, { notes: e.target.value })} placeholder="Anything he should know: a referral, a role you saw, an angle to lead with" />
                  </Field>
                </div>
              ) : (
                <button onClick={() => patch(r.key, { showNotes: true })} className="mt-3 text-[12.5px] font-semibold underline-offset-2 hover:underline" style={{ color: "var(--color-ink-2)" }}>
                  Add a note for him
                </button>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <button
        onClick={() => setRows((rs) => [...rs, blank(Date.now())])}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-[16px] border border-dashed py-3 text-[13.5px] font-semibold transition-colors hover:bg-[var(--color-s2)]"
        style={{ borderColor: "var(--color-line)", color: "var(--color-ink-2)" }}
      >
        <IconAdd className="size-5" />
        Add another company
      </button>

      <div className="sticky bottom-0 -mx-5 mt-4 px-5 pt-3 pb-1" style={{ background: "linear-gradient(to top, var(--color-s1) 70%, transparent)" }}>
        <Button tone="primary" icon={IconPlay} className="h-12 w-full text-[14.5px]" disabled={!ready} busy={busy} onClick={submit}>
          {rows.length === 1 ? "Brief Balthazar" : `Brief Balthazar on ${rows.length} companies`}
        </Button>
        <p className="mt-2 text-center text-[12px]" style={{ color: "var(--color-ink-3)" }}>
          He only saves drafts. Nothing is sent until you say so.
        </p>
      </div>
    </Sheet>
  );
}

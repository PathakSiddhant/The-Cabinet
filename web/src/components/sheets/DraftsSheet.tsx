import { motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, type Draft } from "../../lib/api";
import { ago, dateTimeIST } from "../../lib/format";
import { refreshAgents, useLive } from "../../lib/live";
import { IconArrowUpRight, IconDanger, IconLetter, IconPaperclip, IconRefresh, IconSend, IconTrash } from "../icons";
import { Button, Confirm, EASE, Empty, Sheet, StatusPill } from "../ui";

/** Letters Balthazar has filed in Gmail. Read them like paper; sending always asks first. */
export function DraftsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const revision = useLive((s) => s.revision);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"send" | "discard" | null>(null);
  const [busy, setBusy] = useState(false);
  const [attachAs, setAttachAs] = useState<string | null>(null);

  const load = useCallback(() => api.balthazar.drafts().then((d) => setDrafts(d.drafts)), []);
  useEffect(() => {
    if (open) load().catch(() => setDrafts([]));
  }, [open, revision, load]);
  useEffect(() => {
    if (open && attachAs === null) api.balthazar.overview().then((o) => setAttachAs(o.profile.attachAs)).catch(() => setAttachAs(""));
  }, [open, attachAs]);
  useEffect(() => {
    if (!open) setSelected(null);
  }, [open]);

  const draft = drafts?.find((d) => d.id === selected) ?? null;
  const live = drafts?.filter((d) => d.status === "drafted") ?? [];
  const past = drafts?.filter((d) => d.status !== "drafted") ?? [];

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      setConfirm(null);
      await Promise.all([load(), refreshAgents()]);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={draft ? draft.companyName : "Drafts"}
      subtitle={draft ? `Filed ${dateTimeIST(draft.createdAt)} IST` : live.length ? `${live.length} waiting for you in Gmail` : "Letters he filed in Gmail"}
      icon={IconLetter}
      width={520}
      actions={
        draft ? (
          <button onClick={() => setSelected(null)} className="h-9 rounded-full px-3 text-[13px] font-semibold transition-colors hover:bg-[var(--color-s2)]">
            All drafts
          </button>
        ) : (
          <button onClick={() => run(() => api.balthazar.sync(), "Checked against Gmail")} title="Check which drafts you sent or deleted in Gmail" aria-label="Sync with Gmail" className="grid size-9 place-items-center rounded-full transition-colors hover:bg-[var(--color-s2)]">
            <IconRefresh className="size-[18px]" />
          </button>
        )
      }
    >
      {draft ? (
        <Letter draft={draft} attachAs={attachAs} busy={busy} onSend={() => setConfirm("send")} onDiscard={() => setConfirm("discard")} />
      ) : drafts === null ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[68px] animate-pulse rounded-[14px]" style={{ background: "var(--color-s2)" }} />
          ))}
        </div>
      ) : drafts.length === 0 ? (
        <Empty icon={IconLetter} title="No drafts yet">
          When Balthazar finishes a brief, the letter lands here and in your Gmail Drafts.
        </Empty>
      ) : (
        <>
          <List items={live} onPick={setSelected} />
          {past.length > 0 && (
            <>
              <h3 className="mt-6 mb-1 px-3 text-[12.5px] font-semibold" style={{ color: "var(--color-ink-3)" }}>
                Earlier
              </h3>
              <List items={past} onPick={setSelected} />
            </>
          )}
        </>
      )}

      <Confirm
        open={confirm === "send"}
        onClose={() => setConfirm(null)}
        onConfirm={() => draft && run(() => api.balthazar.send(draft.id), `Sent to ${draft.companyName}`)}
        title={`Send this to ${draft?.companyName}?`}
        confirmText="Send it now"
        icon={IconSend}
        busy={busy}
      >
        It goes from your Gmail to <b>{draft?.to.join(", ")}</b>
        {draft?.cc.length ? (
          <>
            , with <b>{draft.cc.join(", ")}</b> in CC
          </>
        ) : null}
        . Once it's sent there's no taking it back.
      </Confirm>
      <Confirm
        open={confirm === "discard"}
        onClose={() => setConfirm(null)}
        onConfirm={() => draft && run(() => api.balthazar.discard(draft.id), "Draft discarded")}
        title="Throw this draft away?"
        confirmText="Discard"
        tone="danger"
        icon={IconTrash}
        busy={busy}
      >
        It's deleted from your Gmail Drafts too. The company stays in the ledger.
      </Confirm>
    </Sheet>
  );
}

function List({ items, onPick }: { items: Draft[]; onPick: (id: string) => void }) {
  return (
    <ul className="space-y-1">
      {items.map((d, i) => (
        <motion.li key={d.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: Math.min(i, 10) * 0.025, ease: EASE }}>
          <button onClick={() => onPick(d.id)} className="flex w-full items-start gap-3 rounded-[14px] px-3 py-3 text-left transition-colors hover:bg-[var(--color-s2)]">
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate text-[14px] font-semibold">{d.companyName}</span>
                <span className="shrink-0 text-[11.5px]" style={{ color: "var(--color-ink-3)" }}>
                  {ago(d.createdAt)}
                </span>
              </span>
              <span className="mt-0.5 block truncate text-[13px]" style={{ color: "var(--color-ink-2)" }}>
                {d.subject}
              </span>
            </span>
            {d.status !== "drafted" && <StatusPill status={d.status} />}
          </button>
        </motion.li>
      ))}
    </ul>
  );
}

function Letter({ draft: d, attachAs, busy, onSend, onDiscard }: { draft: Draft; attachAs: string | null; busy: boolean; onSend: () => void; onDiscard: () => void }) {
  const gmailUrl = d.gmailMessageId ? `https://mail.google.com/mail/u/0/#drafts?compose=${d.gmailMessageId}` : "https://mail.google.com/mail/u/0/#drafts";
  const flags = [...(d.meta.warnings ?? []), ...(d.meta.flags ?? [])];
  return (
    <div>
      {/* The paper */}
      <article className="rounded-[18px] p-5" style={{ background: "var(--color-paper)", color: "var(--color-paper-ink)", boxShadow: "0 1px 0 oklch(1 0 0) inset, 0 14px 30px -18px oklch(0.2 0.04 250 / 0.35), 0 0 0 1px oklch(0.2 0.03 250 / 0.08)" }}>
        <dl className="space-y-1.5 border-b pb-3 text-[13px]" style={{ borderColor: "oklch(0.2 0.02 250 / 0.08)" }}>
          <Row k="To" v={d.to.join(", ")} />
          {d.cc.length > 0 && <Row k="Cc" v={d.cc.join(", ")} />}
          <Row k="Subject" v={<b>{d.subject}</b>} />
        </dl>
        <div className="pt-4 text-[14px] leading-[1.7] whitespace-pre-wrap">{d.bodyText}</div>
        {attachAs && (
          <div className="mt-4 inline-flex items-center gap-2 rounded-[10px] border px-3 py-2 text-[12.5px] font-medium" style={{ borderColor: "oklch(0.2 0.02 250 / 0.12)" }}>
            <IconPaperclip className="size-4" style={{ color: "oklch(0.6 0.2 27)" }} />
            {attachAs}
          </div>
        )}
      </article>

      {/* Why he wrote it this way */}
      {(d.template || d.meta.routingReason || d.meta.templateReason) && (
        <section className="mt-5 space-y-2 text-[13px] leading-snug" style={{ color: "var(--color-ink-2)" }}>
          {d.template && (
            <p>
              <span className="font-semibold" style={{ color: "var(--color-ink)" }}>
                Template:{" "}
              </span>
              {d.template}
              {d.meta.templateReason && `. ${d.meta.templateReason}`}
            </p>
          )}
          {d.meta.routingReason && (
            <p>
              <span className="font-semibold" style={{ color: "var(--color-ink)" }}>
                Who and why:{" "}
              </span>
              {d.meta.routingReason}
            </p>
          )}
          {d.meta.wordCount ? <p style={{ color: "var(--color-ink-3)" }}>{d.meta.wordCount} words</p> : null}
        </section>
      )}
      {flags.length > 0 && (
        <ul className="mt-4 space-y-1.5 rounded-[16px] p-3.5" style={{ background: "color-mix(in oklab, oklch(0.75 0.15 70) 12%, var(--color-s1))" }}>
          {flags.map((f) => (
            <li key={f} className="flex gap-2 text-[13px] leading-snug">
              <IconDanger className="mt-0.5 size-4 shrink-0" style={{ color: "oklch(0.62 0.15 60)" }} />
              {f}
            </li>
          ))}
        </ul>
      )}

      <div className="sticky bottom-0 -mx-5 mt-5 flex gap-2 px-5 pt-3 pb-1" style={{ background: "linear-gradient(to top, var(--color-s1) 70%, transparent)" }}>
        {d.status === "drafted" ? (
          <>
            <a href={gmailUrl} target="_blank" rel="noreferrer" className="flex-1">
              <Button tone="outline" icon={IconArrowUpRight} className="w-full">
                Open in Gmail
              </Button>
            </a>
            <Button tone="ghost" icon={IconTrash} onClick={onDiscard} disabled={busy} aria-label="Discard">
              Discard
            </Button>
            <Button tone="dark" icon={IconSend} onClick={onSend} disabled={busy}>
              Send
            </Button>
          </>
        ) : (
          <StatusPill status={d.status} />
        )}
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-14 shrink-0" style={{ color: "var(--color-paper-ink-2)" }}>
        {k}
      </dt>
      <dd className="min-w-0 break-words">{v}</dd>
    </div>
  );
}

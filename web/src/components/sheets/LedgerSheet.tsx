import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api, type Company } from "../../lib/api";
import { dayIST } from "../../lib/format";
import { useLive } from "../../lib/live";
import { IconAdd, IconArchive, IconSearch2, IconTrash } from "../icons";
import { Button, Confirm, EASE, Empty, inputClass, Sheet, StatusPill } from "../ui";

const STATUSES = ["researched", "drafted", "emailed", "replied", "interview", "on_hold", "rejected"];
const LABEL: Record<string, string> = { researched: "Researched", drafted: "In Drafts", emailed: "Emailed", replied: "Replied", interview: "Interview", on_hold: "On hold", rejected: "Closed" };

/** A soft, stable colour per company, computed locally (no logo lookups leave the machine). */
function tileColor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `oklch(0.9 0.06 ${h})`;
}

/** Every company Balthazar knows about, so nobody gets written to twice. */
export function LedgerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const revision = useLive((s) => s.revision);
  const [companies, setCompanies] = useState<Company[] | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [removing, setRemoving] = useState<Company | null>(null);

  const load = useCallback(() => api.balthazar.ledger().then((d) => setCompanies(d.companies)), []);
  useEffect(() => {
    if (open) load().catch(() => setCompanies([]));
  }, [open, revision, load]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    companies?.forEach((x) => (c[x.status] = (c[x.status] ?? 0) + 1));
    return c;
  }, [companies]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (companies ?? []).filter((c) => (filter === "all" || c.status === filter) && (!term || c.name.toLowerCase().includes(term) || (c.domain ?? "").includes(term)));
  }, [companies, q, filter]);

  async function add() {
    try {
      await api.balthazar.addCompany({ name: name.trim(), domain: domain.trim() || undefined, status: "emailed" });
      toast.success(`${name.trim()} is in the ledger`);
      setName("");
      setDomain("");
      setAdding(false);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Ledger"
      subtitle={companies ? `${companies.length} companies on record` : "Loading"}
      icon={IconArchive}
      width={520}
      actions={
        <Button tone="ghost" icon={IconAdd} onClick={() => setAdding((a) => !a)} className="h-9 px-3">
          Add
        </Button>
      }
    >
      {adding && (
        <motion.form
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE }}
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) add();
          }}
          className="mb-4 rounded-[18px] p-4"
          style={{ background: "var(--color-s2)" }}
        >
          <p className="mb-3 text-[13px]" style={{ color: "var(--color-ink-2)" }}>
            Wrote to someone yourself? Add them so Balthazar knows.
          </p>
          <div className="grid grid-cols-[1.2fr_1fr_auto] gap-2">
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Company" autoFocus />
            <input className={inputClass} value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="company.com" />
            <Button tone="dark" type="submit" disabled={!name.trim()} className="h-[42px]">
              Add
            </Button>
          </div>
        </motion.form>
      )}

      <div className="relative mb-3">
        <IconSearch2 className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2" style={{ color: "var(--color-ink-3)" }} />
        <input className={`${inputClass} pl-10`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search companies or domains" />
      </div>
      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
        {["all", ...STATUSES.filter((s) => counts[s])].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className="shrink-0 rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition-colors"
            style={{ background: filter === s ? "#26323c" : "var(--color-s2)", color: filter === s ? "#fff" : "var(--color-ink-2)" }}
          >
            {s === "all" ? "All" : LABEL[s]}
            <span className="tabular ml-1.5 opacity-60">{s === "all" ? (companies?.length ?? 0) : counts[s]}</span>
          </button>
        ))}
      </div>

      {companies && companies.length === 0 ? (
        <Empty icon={IconArchive} title="The ledger is empty">
          It fills up as Balthazar writes, and with every company in your sent mail once he studies it.
        </Empty>
      ) : shown.length === 0 && companies ? (
        <p className="px-3 py-8 text-center text-[13.5px]" style={{ color: "var(--color-ink-3)" }}>
          No company matches that.
        </p>
      ) : (
        <ul className="divide-y" style={{ borderColor: "var(--color-line-soft)" }}>
          {shown.map((c) => (
            <li key={c.id} className="group flex items-center gap-3 px-1 py-2.5" style={{ borderColor: "var(--color-line-soft)" }}>
              <span className="font-display grid size-9 shrink-0 place-items-center rounded-[10px] text-[15px] font-bold" style={{ background: tileColor(c.name), color: "#26323c" }}>
                {c.name.replace(/[^A-Za-z0-9]/g, "").slice(0, 1).toUpperCase() || "?"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{c.name}</span>
                <span className="block truncate text-[12px]" style={{ color: "var(--color-ink-3)" }}>
                  {[c.domain, c.firstContactAt && `first written ${dayIST(c.firstContactAt)}`].filter(Boolean).join(" · ")}
                </span>
              </span>
              <label className="relative">
                <span className="sr-only">Status of {c.name}</span>
                <select
                  value={c.status}
                  onChange={async (e) => {
                    const status = e.target.value;
                    setCompanies((cs) => cs?.map((x) => (x.id === c.id ? { ...x, status } : x)) ?? null);
                    await api.balthazar.setStatus(c.id, status).catch((err) => toast.error(err.message));
                  }}
                  className="absolute inset-0 cursor-pointer opacity-0"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {LABEL[s]}
                    </option>
                  ))}
                </select>
                <StatusPill status={c.status} />
              </label>
              <button onClick={() => setRemoving(c)} aria-label={`Remove ${c.name}`} className="grid size-8 place-items-center rounded-full opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[var(--color-s2)] focus-visible:opacity-100">
                <IconTrash className="size-4" style={{ color: "var(--color-ink-3)" }} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Confirm
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          if (!removing) return;
          await api.balthazar.removeCompany(removing.id).catch((e) => toast.error(e.message));
          setRemoving(null);
          load();
        }}
        title={`Forget ${removing?.name}?`}
        confirmText="Remove"
        tone="danger"
        icon={IconTrash}
      >
        Balthazar won't warn you about writing to them again. Drafts and sent mail are not touched.
      </Confirm>
    </Sheet>
  );
}

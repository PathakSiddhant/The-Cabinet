/**
 * Shared pieces for the Cabinet's chrome. One radius scale (12 controls, 18 inner blocks,
 * 26 panels), one ink, the minister's accent for emphasis, Solar icons throughout.
 */
import { AnimatePresence, motion } from "motion/react";
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { IconClose, type Icon } from "./icons";

export const EASE = [0.16, 1, 0.3, 1] as const;
export const INK = "#26323c";
export const MYNA = "#ffc933";

type Tone = "primary" | "dark" | "ghost" | "outline" | "danger";

export function Button({ tone = "outline", icon: I, children, className = "", busy, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; icon?: Icon; busy?: boolean }) {
  const tones: Record<Tone, string> = {
    primary: "bg-[#ffc933] text-[#2a2100] hover:bg-[#ffd452] shadow-[0_1px_0_oklch(1_0_0/0.5)_inset,0_6px_14px_-6px_oklch(0.7_0.15_80/0.7)]",
    dark: "bg-[#26323c] text-white hover:bg-[#33424e]",
    ghost: "hover:bg-[var(--color-s2)]",
    outline: "border border-[var(--color-line)] hover:bg-[var(--color-s2)]",
    danger: "bg-[oklch(0.6_0.2_27)] text-white hover:bg-[oklch(0.55_0.2_27)]",
  };
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      className={`inline-flex h-10 items-center justify-center gap-2 rounded-[12px] px-4 text-[13.5px] font-semibold whitespace-nowrap transition-[background-color,transform,opacity] duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 ${tones[tone]} ${className}`}
    >
      {busy ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : I && <I className="size-[18px] shrink-0" />}
      {children}
    </button>
  );
}

/** Left-hand work panel. The minister card owns the right-hand side. */
export function Sheet({ open, onClose, title, subtitle, icon: I, actions, children, width = 460 }: { open: boolean; onClose: () => void; title: string; subtitle?: ReactNode; icon?: Icon; actions?: ReactNode; children: ReactNode; width?: number }) {
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && !(e.target as HTMLElement)?.closest("input, textarea") && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.section
          role="dialog"
          aria-label={title}
          initial={{ opacity: 0, x: -40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40, transition: { duration: 0.2 } }}
          transition={{ duration: 0.5, ease: EASE }}
          className="absolute top-[84px] bottom-[92px] left-4 flex flex-col overflow-hidden rounded-[26px]"
          style={{ width: `min(${width}px, calc(100vw - 2rem))`, zIndex: "var(--z-drawer)", background: "var(--color-s1)", boxShadow: "0 30px 60px -20px oklch(0.2 0.04 250 / 0.4), 0 0 0 1px oklch(0.2 0.03 250 / 0.06)" }}
        >
          <header className="flex shrink-0 items-start gap-3 px-5 pt-5 pb-4">
            {I && (
              <span className="grid size-10 shrink-0 place-items-center rounded-[12px]" style={{ background: "var(--color-s2)" }}>
                <I className="size-[22px]" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-[22px] leading-tight font-bold tracking-[-0.02em]">{title}</h2>
              {subtitle && (
                <p className="mt-0.5 text-[13px]" style={{ color: "var(--color-ink-3)" }}>
                  {subtitle}
                </p>
              )}
            </div>
            {actions}
            <button onClick={onClose} aria-label="Close" className="grid size-9 shrink-0 place-items-center rounded-full transition-colors hover:bg-[var(--color-s2)]">
              <IconClose className="size-[18px]" />
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px] font-semibold">
        {label}
        {hint && (
          <span className="text-[12px] font-normal" style={{ color: "var(--color-ink-3)" }}>
            {hint}
          </span>
        )}
      </span>
      {children}
    </label>
  );
}

export const inputClass =
  "w-full rounded-[12px] border border-[var(--color-line)] bg-[var(--color-s1)] px-3.5 py-2.5 text-[14px] text-[var(--color-ink)] placeholder:text-[var(--color-ink-3)] transition-[border-color,box-shadow] outline-none focus:border-[var(--color-myna-strong)] focus:shadow-[0_0_0_3px_oklch(0.85_0.165_88/0.3)]";

const STATUS: Record<string, { label: string; bg: string; fg: string }> = {
  queued: { label: "Queued", bg: "oklch(0.93 0.01 250)", fg: "oklch(0.4 0.02 250)" },
  running: { label: "Working", bg: "oklch(0.93 0.09 88)", fg: "oklch(0.38 0.09 75)" },
  waiting: { label: "Needs you", bg: "oklch(0.92 0.08 60)", fg: "oklch(0.42 0.12 55)" },
  done: { label: "Done", bg: "oklch(0.93 0.06 155)", fg: "oklch(0.38 0.1 155)" },
  failed: { label: "Failed", bg: "oklch(0.93 0.05 27)", fg: "oklch(0.45 0.16 27)" },
  cancelled: { label: "Cancelled", bg: "oklch(0.94 0.005 250)", fg: "oklch(0.5 0.01 250)" },
  skipped: { label: "Skipped", bg: "oklch(0.94 0.005 250)", fg: "oklch(0.5 0.01 250)" },
  drafted: { label: "In Drafts", bg: "oklch(0.93 0.09 88)", fg: "oklch(0.38 0.09 75)" },
  sent: { label: "Sent", bg: "oklch(0.93 0.06 155)", fg: "oklch(0.38 0.1 155)" },
  discarded: { label: "Discarded", bg: "oklch(0.94 0.005 250)", fg: "oklch(0.5 0.01 250)" },
  missing: { label: "Gone from Gmail", bg: "oklch(0.93 0.05 27)", fg: "oklch(0.45 0.16 27)" },
  emailed: { label: "Emailed", bg: "oklch(0.93 0.06 155)", fg: "oklch(0.38 0.1 155)" },
  replied: { label: "Replied", bg: "oklch(0.92 0.07 250)", fg: "oklch(0.4 0.12 255)" },
  researched: { label: "Researched", bg: "oklch(0.93 0.01 250)", fg: "oklch(0.4 0.02 250)" },
  interview: { label: "Interview", bg: "oklch(0.92 0.08 300)", fg: "oklch(0.4 0.14 300)" },
  on_hold: { label: "On hold", bg: "oklch(0.94 0.005 250)", fg: "oklch(0.5 0.01 250)" },
  rejected: { label: "Closed", bg: "oklch(0.93 0.05 27)", fg: "oklch(0.45 0.16 27)" },
};

export function StatusPill({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, bg: "var(--color-s2)", fg: "var(--color-ink-2)" };
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold" style={{ background: s.bg, color: s.fg }}>
      {status === "running" && <span className="live-dot size-1.5 rounded-full" style={{ background: "currentColor" }} />}
      {s.label}
    </span>
  );
}

export function Empty({ icon: I, title, children }: { icon: Icon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="mb-4 grid size-16 place-items-center rounded-[20px]" style={{ background: "var(--color-s2)" }}>
        <I className="size-9" />
      </span>
      <h3 className="font-display text-[18px] font-bold tracking-[-0.01em]">{title}</h3>
      {children && (
        <div className="mt-1.5 max-w-[34ch] text-[13.5px] leading-relaxed" style={{ color: "var(--color-ink-3)" }}>
          {children}
        </div>
      )}
    </div>
  );
}

/** Centered modal. Used for confirmations and settings. */
export function Modal({ open, onClose, children, width = 440, label }: { open: boolean; onClose: () => void; children: ReactNode; width?: number; label: string }) {
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 grid place-items-center p-4" style={{ zIndex: "var(--z-modal)" }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 backdrop-blur-[3px]" style={{ background: "oklch(0.2 0.03 250 / 0.28)" }} onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal
            aria-label={label}
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.15 } }}
            transition={{ duration: 0.4, ease: EASE }}
            className="relative max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-[26px] p-6"
            style={{ maxWidth: width, background: "var(--color-s1)", boxShadow: "0 40px 80px -24px oklch(0.2 0.04 250 / 0.5)" }}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Confirm({ open, onClose, onConfirm, title, children, confirmText, tone = "dark", busy, icon }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; children: ReactNode; confirmText: string; tone?: "dark" | "danger" | "primary"; busy?: boolean; icon?: Icon }) {
  return (
    <Modal open={open} onClose={onClose} label={title} width={420}>
      <h2 className="font-display text-[21px] font-bold tracking-[-0.02em]">{title}</h2>
      <div className="mt-2 text-[14px] leading-relaxed" style={{ color: "var(--color-ink-2)" }}>
        {children}
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Button tone="ghost" onClick={onClose}>
          Not now
        </Button>
        <Button tone={tone} onClick={onConfirm} busy={busy} icon={icon}>
          {confirmText}
        </Button>
      </div>
    </Modal>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-[5px] border px-1 font-mono text-[10.5px] leading-[16px]" style={{ borderColor: "var(--color-line)", color: "var(--color-ink-3)" }}>
      {children}
    </kbd>
  );
}

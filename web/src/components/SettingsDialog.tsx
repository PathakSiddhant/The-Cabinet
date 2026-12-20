import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { api } from "../lib/api";
import { dateTimeIST } from "../lib/format";
import { refreshAgents, refreshSystem, useLive } from "../lib/live";
import { requestPlace } from "../lib/sky";
import { useSky } from "../lib/useSky";
import { IconArrowUpRight, IconCheck, IconCopyDone, IconLocation, IconPlug, IconUpload, LogoClaude, LogoGmail } from "./icons";
import { Button, inputClass, Modal } from "./ui";

const CONSOLE = {
  gmailApi: "https://console.cloud.google.com/apis/library/gmail.googleapis.com",
  consent: "https://console.cloud.google.com/auth/overview",
  client: "https://console.cloud.google.com/auth/clients/create",
};

export function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const system = useLive((s) => s.system);
  const g = system?.google;

  useEffect(() => {
    if (open) refreshSystem().catch(() => {});
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} label="Settings" width={560}>
      <h2 className="font-display text-[26px] font-bold tracking-[-0.02em]">Settings</h2>
      <p className="mt-1 text-[13.5px]" style={{ color: "var(--color-ink-3)" }}>
        Everything stays on this computer. Keys and tokens live in the data folder, never in the repo.
      </p>

      <Section icon={<LogoGmail className="size-6" />} title="Gmail" status={g?.connected ? { ok: true, text: "Connected" } : { ok: false, text: "Not connected" }}>
        {g?.connected ? <Connected email={g.email} at={g.connectedAt} /> : <ConnectGmail configured={!!g?.clientConfigured} />}
      </Section>

      <Section icon={<LogoClaude className="size-6" />} title="Claude" status={system?.claude.ok ? { ok: true, text: "Signed in" } : { ok: false, text: "Not found" }}>
        <p className="text-[13.5px] leading-relaxed" style={{ color: "var(--color-ink-2)" }}>
          {system?.claude.ok ? (
            <>Ministers think with the Claude Code on this computer (version {system.claude.version?.replace(/\s*\(.*\)\s*$/, "")}), on your subscription. No API key, no per-call billing.</>
          ) : (
            <>Install Claude Code and run it once to sign in. Ministers use it to think, on your subscription.</>
          )}
        </p>
      </Section>

      <SkySection />
    </Modal>
  );
}

function Section({ icon, title, status, children }: { icon: ReactNode; title: string; status?: { ok: boolean; text: string }; children: ReactNode }) {
  return (
    <section className="mt-5 rounded-[20px] border p-4" style={{ borderColor: "var(--color-line-soft)" }}>
      <header className="mb-3 flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-[12px]" style={{ background: "var(--color-s2)" }}>
          {icon}
        </span>
        <h3 className="flex-1 text-[16px] font-semibold">{title}</h3>
        {status && (
          <span className="flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: status.ok ? "oklch(0.5 0.13 150)" : "oklch(0.55 0.14 55)" }}>
            <span className="size-2 rounded-full" style={{ background: "currentColor" }} />
            {status.text}
          </span>
        )}
      </header>
      {children}
    </section>
  );
}

function Connected({ email, at }: { email: string | null; at: string | null }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0 text-[13.5px]">
        <p className="truncate font-semibold">{email}</p>
        {at && <p style={{ color: "var(--color-ink-3)" }}>Since {dateTimeIST(at)} IST</p>}
      </div>
      <Button
        tone="ghost"
        busy={busy}
        onClick={async () => {
          setBusy(true);
          await api.googleDisconnect().catch((e) => toast.error(e.message));
          await Promise.all([refreshSystem(), refreshAgents()]);
          setBusy(false);
        }}
      >
        Disconnect
      </Button>
    </div>
  );
}

/** Three steps: make a Google sign-in key, hand it to the Cabinet, then sign in. */
function ConnectGmail({ configured }: { configured: boolean }) {
  const [json, setJson] = useState("");
  const [saving, setSaving] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [drag, setDrag] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onMsg = async (e: MessageEvent) => {
      if (e.data?.cabinet !== "google") return;
      setConnecting(false);
      await Promise.all([refreshSystem(), refreshAgents()]);
      if (e.data.ok) toast.success("Gmail is connected", { description: "Balthazar can file drafts now. He still never sends on his own." });
      else toast.error("Gmail wasn't connected", { description: "Google said no. Try again, or check the consent screen's test users." });
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);

  async function save(text: string) {
    setSaving(true);
    try {
      await api.googleClient(text);
      await refreshSystem();
      setJson("");
      toast.success("Key saved", { description: "Now sign in with the Gmail account you send outreach from." });
    } catch (e) {
      toast.error("That file didn't work", { description: (e as Error).message });
    } finally {
      setSaving(false);
    }
  }

  async function connect() {
    setConnecting(true);
    try {
      const { url } = await api.googleAuthUrl();
      const w = 520;
      const h = 680;
      window.open(url, "cabinet-google", `width=${w},height=${h},left=${(screen.width - w) / 2},top=${(screen.height - h) / 2}`);
    } catch (e) {
      setConnecting(false);
      toast.error((e as Error).message);
    }
  }

  return (
    <ol className="space-y-4">
      <Step n={1} done={configured} title="Make a Google sign-in key for the Cabinet">
        <p>Once, in Google Cloud, with the Gmail account you send outreach from. It takes about five minutes.</p>
        <ul className="mt-2 space-y-1.5">
          <LinkRow href={CONSOLE.gmailApi}>Turn on the Gmail API</LinkRow>
          <LinkRow href={CONSOLE.consent}>Set up the consent screen as External, and add yourself as a test user</LinkRow>
          <LinkRow href={CONSOLE.client}>Create an OAuth client of type Desktop app, then download its JSON</LinkRow>
        </ul>
      </Step>

      <Step n={2} done={configured} title="Hand the key to the Cabinet">
        {configured ? (
          <p>Saved on this computer.</p>
        ) : (
          <>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={async (e) => {
                e.preventDefault();
                setDrag(false);
                const f = e.dataTransfer.files[0];
                if (f) save(await f.text());
              }}
              onClick={() => file.current?.click()}
              className="mt-1 flex cursor-pointer flex-col items-center gap-1.5 rounded-[16px] border-2 border-dashed px-4 py-5 text-center transition-colors"
              style={{ borderColor: drag ? "var(--color-myna-strong)" : "var(--color-line)", background: drag ? "color-mix(in oklab, #ffc933 10%, var(--color-s1))" : undefined }}
            >
              <IconUpload className="size-7" style={{ color: "var(--color-ink-3)" }} />
              <span className="text-[13.5px] font-semibold">Drop the downloaded JSON here</span>
              <span className="text-[12px]" style={{ color: "var(--color-ink-3)" }}>
                or click to choose it
              </span>
              <input
                ref={file}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) save(await f.text());
                }}
              />
            </div>
            <details className="mt-2">
              <summary className="cursor-pointer text-[12.5px] font-semibold" style={{ color: "var(--color-ink-2)" }}>
                Paste it instead
              </summary>
              <textarea className={`${inputClass} mt-2 min-h-[80px] font-mono text-[12px]`} value={json} onChange={(e) => setJson(e.target.value)} placeholder={'{"installed": {"client_id": "..."}}'} />
              <Button tone="dark" className="mt-2" disabled={!json.trim()} busy={saving} onClick={() => save(json)}>
                Save key
              </Button>
            </details>
          </>
        )}
      </Step>

      <Step n={3} title="Sign in and allow drafts">
        <p>Google will ask to let the Cabinet read your mail and manage drafts. It never sends without you.</p>
        <Button tone="primary" icon={IconPlug} className="mt-3" disabled={!configured} busy={connecting} onClick={connect}>
          Connect Gmail
        </Button>
      </Step>
    </ol>
  );
}

function Step({ n, title, done, children }: { n: number; title: string; done?: boolean; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="font-display tabular grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-bold" style={{ background: done ? "oklch(0.68 0.14 150)" : "var(--color-s2)", color: done ? "#fff" : "var(--color-ink-2)" }}>
        {done ? <IconCheck className="size-4" /> : n}
      </span>
      <div className="min-w-0 flex-1 text-[13.5px] leading-relaxed" style={{ color: "var(--color-ink-2)" }}>
        <p className="mb-1 text-[14px] font-semibold" style={{ color: "var(--color-ink)" }}>
          {title}
        </p>
        {children}
      </div>
    </li>
  );
}

function LinkRow({ href, children }: { href: string; children: ReactNode }) {
  return (
    <li>
      <a href={href} target="_blank" rel="noreferrer" className="group inline-flex items-start gap-1.5 font-medium underline-offset-2 hover:underline" style={{ color: "var(--color-ink)" }}>
        <IconArrowUpRight className="mt-[3px] size-4 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        {children}
      </a>
    </li>
  );
}

function SkySection() {
  const { place } = useSky();
  const [asking, setAsking] = useState(false);
  return (
    <Section icon={<IconLocation className="size-6" style={{ color: "oklch(0.62 0.12 230)" }} />} title="Sky and light">
      <div className="flex items-center justify-between gap-3 text-[13.5px]">
        <p className="leading-relaxed" style={{ color: "var(--color-ink-2)" }}>
          {place.source === "device" ? "The office follows the real sun where you are." : "Using central India for the sun. Share your location for your exact sky."}
          <span className="block text-[12px]" style={{ color: "var(--color-ink-3)" }}>
            Rounded to about a kilometre. Stored only in this browser.
          </span>
        </p>
        <Button
          tone="outline"
          icon={place.source === "device" ? IconCopyDone : IconLocation}
          busy={asking}
          onClick={async () => {
            setAsking(true);
            await requestPlace();
            setAsking(false);
            location.reload();
          }}
        >
          {place.source === "device" ? "Update" : "Use my location"}
        </Button>
      </div>
    </Section>
  );
}

import { randomUUID } from "node:crypto";
import type { Router } from "express";
import { ROLE } from "../../config.js";
import type { AgentModule } from "../../core/agents.js";
import { probeClaude } from "../../core/claude.js";
import { db, kvGet } from "../../core/db.js";
import { createRun, enqueue, getRun, setConcurrency } from "../../core/runs.js";
import { nowIso } from "../../core/time.js";
import * as gmail from "../../integrations/google/gmail.js";
import { googleStatus } from "../../integrations/google/oauth.js";
import { outreachRun, parseContacts, type BriefInput } from "./pipeline.js";
import { ensureProfileFiles, loadProfile, playbookIsExample, readPlaybook, readStyleGuide, resumeInfo } from "./profile.js";
import { CATEGORY_LABEL } from "./schemas.js";
import { countSent, getDraft, listCompanies, listDrafts, listSent, migrate, setCompanyStatus, setDraftStatus, upsertCompany } from "./store.js";
import { studyRun } from "./study.js";

/**
 * Balthazar, Minister of Outreach.
 * The common myna is famous for copying human speech; this one writes in yours.
 */

const manifest: AgentModule["manifest"] = {
  id: "balthazar",
  name: "Balthazar",
  portfolio: "Minister of Outreach",
  brief: "Researches a company, picks the right template from your playbook, writes the email in your voice and files it in Gmail Drafts with your resume. Never sends anything on his own.",
  persona: {
    seat: 1,
    species: "Common myna",
    latin: "Acridotheres tristis",
    tagline: "Writes your cold emails so they never land cold.",
    bio: "Mynas copy voices for fun. I do it for a living. Hand me a company and the people you want to reach, and I'll do the homework, pick the right play from your playbook and write it the way you would. Then I seal it in your Drafts and wait. The send button is yours.",
    superpowers: [
      { icon: "research", text: "Does the homework before writing a word" },
      { icon: "voice", text: "Sounds like you, not like a bot" },
      { icon: "target", text: "Finds the one person who should read it" },
      { icon: "shield", text: "Never guesses an email address" },
    ],
    loves: ["A subject line that fits on a phone", "Proof over adjectives", "Founders who reply on a Sunday"],
    hates: ["\u201cI hope this email finds you well\u201d", "Buzzwords in a trench coat", "Writing to the same company twice"],
    quirks: ["Polishes his monocle before every draft", "Hums while the quality check runs", "Squints at companies you've already written to"],
    tools: [
      { icon: "search", text: "Web search" },
      { icon: "globe", text: "Company websites" },
      { icon: "gmail", text: "Gmail drafts" },
      { icon: "label", text: "Gmail labels" },
      { icon: "playbook", text: "Your playbook" },
      { icon: "sent", text: "Your sent mail" },
    ],
    boundaries: ["Never presses send. That one is yours.", "Never invents experience you don't have", "Never writes to anyone you didn't name"],
    characterSource: "Hand-built in Three.js, one primitive at a time",
    joined: "2026-12-19",
  },
  character: { species: "myna", palette: { body: "#9a6440", accent: "#ffc933", detail: "#2fa39a" } },
  room: { id: "outreach", label: "Outreach Bureau", origin: [-13, -8.5], size: [10, 7.5] },
  stations: [
    { id: "desk", label: "Research desk", at: [2, 2] },
    { id: "writing", label: "Writing table", at: [5.5, 2] },
    { id: "archive", label: "Ledger cabinet", at: [1, 5.5] },
    { id: "inspection", label: "Review lamp", at: [5.5, 5] },
    { id: "mailroom", label: "Outbox", at: [8, 5.5] },
    { id: "library", label: "Letter archive", at: [8, 1.5] },
    { id: "lounge", label: "Perch", at: [4, 4] },
  ],
  stages: [
    { id: "intake", label: "Brief", station: "desk" },
    { id: "ledger", label: "Ledger", station: "archive" },
    { id: "research", label: "Research", station: "desk" },
    { id: "compose", label: "Write", station: "writing" },
    { id: "review", label: "Review", station: "inspection" },
    { id: "draft", label: "Gmail draft", station: "mailroom" },
    { id: "report", label: "Report", station: "mailroom" },
  ],
};

let lastSync = 0;

/** Reconcile drafts with Gmail: did the owner send or delete them from Gmail itself? */
async function syncDrafts(): Promise<{ checked: number; sent: number; missing: number }> {
  if (!googleStatus().connected) return { checked: 0, sent: 0, missing: 0 };
  const open = listDrafts().filter((d) => d.status === "drafted" && d.gmailDraftId);
  let sent = 0;
  let missing = 0;
  for (const d of open) {
    const still = await gmail.getDraft(d.gmailDraftId!);
    if (still) continue;
    const after = Math.floor(new Date(d.createdAt).getTime() / 1000) - 60;
    const ids = await gmail.listMessageIds(`in:sent to:${d.to[0]} after:${after}`, 3);
    if (ids.length) {
      const m = await gmail.getMessageMeta(ids[0]);
      setDraftStatus(d.id, "sent", m.date);
      if (d.companyId) setCompanyStatus(d.companyId, "emailed");
      sent++;
    } else {
      setDraftStatus(d.id, "missing");
      missing++;
    }
  }
  lastSync = Date.now();
  return { checked: open.length, sent, missing };
}

function startBrief(briefs: BriefInput[]) {
  const batchId = briefs.length > 1 ? randomUUID() : null;
  return briefs.map((b) => {
    const run = createRun({ agentId: "balthazar", kind: "outreach", title: `Outreach: ${b.company}`, input: b, batchId });
    enqueue(run, outreachRun);
    return run;
  });
}

const balthazar: AgentModule = {
  manifest,

  init() {
    migrate();
    ensureProfileFiles();
    setConcurrency("balthazar", loadProfile().concurrency);
    // Keep the ledger honest about drafts sent from Gmail directly (the main Cabinet only).
    if (ROLE === "main") setInterval(() => syncDrafts().catch(() => {}), 10 * 60_000).unref();
  },

  async readiness() {
    const g = googleStatus();
    const playbook = readPlaybook();
    const resume = resumeInfo();
    const claude = await probeClaude();
    const study = kvGet<{ at: string; emails: number } | null>("balthazar.study", null);
    return [
      { id: "claude", label: "Claude CLI signed in", ok: claude.ok, hint: claude.ok ? claude.version : "Install Claude Code and run `claude` once to sign in." },
      { id: "gmail", label: "Gmail connected", ok: g.connected, hint: g.connected ? g.email ?? undefined : "Connect Gmail in Settings." },
      { id: "playbook", label: "Playbook written", ok: !!playbook.trim() && !playbookIsExample(playbook), hint: "data/agents/balthazar/playbook.md" },
      { id: "resume", label: "Resume on file", ok: resume.exists, hint: resume.exists ? loadProfile().resume.attachAs : "Put your resume at data/agents/balthazar/resume.pdf" },
      { id: "study", label: "Studied your sent mail", ok: !!study, hint: study ? `${study.emails} emails` : "Run Study once Gmail is connected." },
    ];
  },

  stats() {
    const drafts = listDrafts();
    const companies = listCompanies();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    const todayCount = drafts.filter((d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(d.createdAt)) === today).length;
    return {
      draftsWaiting: drafts.filter((d) => d.status === "drafted").length,
      draftsToday: todayCount,
      sent: drafts.filter((d) => d.status === "sent").length,
      companies: companies.length,
      emailed: companies.filter((c) => c.status === "emailed").length,
      corpus: countSent(),
    };
  },

  routes(r: Router) {
    r.get("/overview", async (_req, res) => {
      const profile = loadProfile();
      res.json({
        profile: {
          owner: profile.owner,
          draftLabel: profile.gmail.draftLabel,
          studyLabel: profile.gmail.studyLabel,
          attachAs: profile.resume.attachAs,
          models: profile.models,
          rules: profile.rules,
          signature: profile.signature,
        },
        study: kvGet("balthazar.study", null),
        styleGuide: readStyleGuide(),
        stats: balthazar.stats(),
        readiness: await balthazar.readiness(),
        categories: CATEGORY_LABEL,
      });
    });

    r.post("/briefs", (req, res) => {
      const items = (Array.isArray(req.body?.briefs) ? req.body.briefs : []) as Partial<BriefInput>[];
      const briefs: BriefInput[] = [];
      const errors: string[] = [];
      items.forEach((b, i) => {
        const company = String(b.company ?? "").trim();
        const contactsRaw = String(b.contactsRaw ?? "");
        if (!company) errors.push(`Row ${i + 1}: company name is required.`);
        else if (!parseContacts(contactsRaw).length) errors.push(`${company}: paste at least one email address.`);
        else
          briefs.push({
            company,
            website: String(b.website ?? "").trim() || null,
            contactsRaw,
            notes: String(b.notes ?? "").trim() || null,
            force: !!b.force,
          });
      });
      if (errors.length || !briefs.length) return res.status(400).json({ error: errors.join(" ") || "No companies given." });
      res.json({ runs: startBrief(briefs) });
    });

    r.post("/runs/:id/retry", (req, res) => {
      const prev = getRun(req.params.id);
      if (!prev || prev.agentId !== "balthazar" || prev.kind !== "outreach") return res.status(404).json({ error: "Run not found" });
      const input = { ...(prev.input as BriefInput), force: !!req.body?.force || (prev.input as BriefInput).force };
      res.json({ runs: startBrief([input]) });
    });

    r.post("/study", (_req, res) => {
      const run = createRun({ agentId: "balthazar", kind: "study", title: "Study: your sent outreach", input: { at: nowIso() } });
      enqueue(run, studyRun);
      res.json({ run });
    });

    r.post("/parse-contacts", (req, res) => res.json({ contacts: parseContacts(String(req.body?.raw ?? "")) }));

    r.get("/drafts", (_req, res) => res.json({ drafts: listDrafts() }));

    /** Sends an existing Gmail draft. Requires an explicit confirmation flag from the UI. */
    r.post("/drafts/:id/send", async (req, res) => {
      if (req.body?.confirm !== true) return res.status(400).json({ error: "Sending needs explicit confirmation." });
      const d = getDraft(req.params.id);
      if (!d || !d.gmailDraftId) return res.status(404).json({ error: "Draft not found" });
      if (d.status !== "drafted") return res.status(409).json({ error: `This draft is already ${d.status}.` });
      try {
        await gmail.sendDraft(d.gmailDraftId);
        setDraftStatus(d.id, "sent", nowIso());
        if (d.companyId) setCompanyStatus(d.companyId, "emailed");
        res.json({ ok: true, draft: getDraft(d.id) });
      } catch (e) {
        res.status(502).json({ error: e instanceof Error ? e.message : String(e) });
      }
    });

    r.post("/drafts/:id/discard", async (req, res) => {
      const d = getDraft(req.params.id);
      if (!d) return res.status(404).json({ error: "Draft not found" });
      if (d.status !== "drafted") return res.status(409).json({ error: `This draft is already ${d.status}.` });
      try {
        if (d.gmailDraftId) await gmail.deleteDraft(d.gmailDraftId);
        setDraftStatus(d.id, "discarded");
        if (d.companyId) setCompanyStatus(d.companyId, "researched");
        res.json({ ok: true });
      } catch (e) {
        res.status(502).json({ error: e instanceof Error ? e.message : String(e) });
      }
    });

    r.post("/sync", async (_req, res) => {
      try {
        res.json(await syncDrafts());
      } catch (e) {
        res.status(502).json({ error: e instanceof Error ? e.message : String(e) });
      }
    });

    r.get("/ledger", (_req, res) => res.json({ companies: listCompanies() }));

    r.post("/ledger", (req, res) => {
      const name = String(req.body?.name ?? "").trim();
      if (!name) return res.status(400).json({ error: "Name is required" });
      const c = upsertCompany({ name, domain: req.body?.domain || null, status: req.body?.status || "emailed", source: "manual", notes: req.body?.notes || null });
      res.json({ company: c });
    });

    r.patch("/ledger/:id", (req, res) => {
      const allowed = ["researched", "drafted", "emailed", "replied", "interview", "on_hold", "rejected"];
      const status = String(req.body?.status ?? "");
      if (!allowed.includes(status)) return res.status(400).json({ error: "Unknown status" });
      setCompanyStatus(req.params.id, status, req.body?.notes);
      res.json({ ok: true });
    });

    r.delete("/ledger/:id", (req, res) => {
      db.prepare("DELETE FROM outreach_companies WHERE id = ?").run(req.params.id);
      res.json({ ok: true });
    });

    r.get("/corpus", (_req, res) =>
      res.json({
        emails: listSent().map((m) => ({ id: m.id, date: m.date, subject: m.subject, to: m.to, cc: m.cc, company: m.company, category: m.category, templateFamily: m.templateFamily, words: m.body.split(/\s+/).length })),
      }),
    );

    r.get("/corpus/:id", (req, res) => {
      const m = listSent().find((x) => x.id === req.params.id);
      if (!m) return res.status(404).json({ error: "Not found" });
      res.json({ email: m });
    });

    r.get("/sync-status", (_req, res) => res.json({ lastSync }));
  },
};

export default balthazar;

import { randomUUID } from "node:crypto";
import { db, parseJson } from "../../core/db.js";
import { nowIso } from "../../core/time.js";

/**
 * Balthazar's ledger: every company Balthazar has seen (from your sent mail or past runs),
 * every draft written, and the sent-mail corpus Balthazar learned from.
 * Lives in data/cabinet.db, never in git.
 */

export function migrate() {
  db.exec(`
  CREATE TABLE IF NOT EXISTS outreach_companies (
    id               TEXT PRIMARY KEY,
    name             TEXT NOT NULL,
    domain           TEXT,
    website          TEXT,
    category         TEXT,
    status           TEXT NOT NULL,      -- researched | drafted | emailed | replied | on_hold | rejected | interview
    source           TEXT NOT NULL,      -- study | agent | manual
    first_contact_at TEXT,
    last_activity_at TEXT NOT NULL,
    last_run_id      TEXT,
    notes            TEXT
  );
  CREATE UNIQUE INDEX IF NOT EXISTS outreach_companies_domain ON outreach_companies(domain) WHERE domain IS NOT NULL;

  CREATE TABLE IF NOT EXISTS outreach_drafts (
    id               TEXT PRIMARY KEY,
    run_id           TEXT NOT NULL,
    company_id       TEXT,
    company_name     TEXT NOT NULL,
    gmail_draft_id   TEXT,
    gmail_message_id TEXT,
    thread_id        TEXT,
    subject          TEXT NOT NULL,
    to_json          TEXT NOT NULL,
    cc_json          TEXT NOT NULL,
    greeting         TEXT NOT NULL,
    body_text        TEXT NOT NULL,
    body_html        TEXT NOT NULL,
    template         TEXT,
    meta_json        TEXT,
    status           TEXT NOT NULL,      -- drafted | sent | discarded | missing
    created_at       TEXT NOT NULL,
    sent_at          TEXT
  );

  CREATE TABLE IF NOT EXISTS outreach_sent (
    id               TEXT PRIMARY KEY,   -- gmail message id
    thread_id        TEXT,
    date             TEXT NOT NULL,
    to_json          TEXT NOT NULL,
    cc_json          TEXT NOT NULL,
    subject          TEXT NOT NULL,
    body             TEXT NOT NULL,
    attachments_json TEXT NOT NULL,
    company          TEXT,
    domain           TEXT,
    category         TEXT,
    template_family  TEXT
  );
  `);
}

// ------------------------------------------------------------ helpers

const FREE_MAIL = new Set(["gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "yahoo.com", "icloud.com", "proton.me", "protonmail.com", "live.com"]);

export function domainOf(input: string | null | undefined): string | null {
  if (!input) return null;
  let s = input.trim().toLowerCase();
  const at = s.lastIndexOf("@");
  if (at >= 0) s = s.slice(at + 1);
  s = s.replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#>\s]/)[0];
  return s || null;
}

/** Strip the display name: `"Jane" <jane@x.com>` -> jane@x.com */
export function bareEmail(addr: string): string {
  const m = addr.match(/<([^>]+)>/);
  return (m ? m[1] : addr).trim().toLowerCase();
}

export function isCompanyDomain(d: string | null) {
  return !!d && !FREE_MAIL.has(d);
}

// ------------------------------------------------------------ companies

export interface Company {
  id: string;
  name: string;
  domain: string | null;
  website: string | null;
  category: string | null;
  status: string;
  source: string;
  firstContactAt: string | null;
  lastActivityAt: string;
  lastRunId: string | null;
  notes: string | null;
}

type CompanyRow = {
  id: string;
  name: string;
  domain: string | null;
  website: string | null;
  category: string | null;
  status: string;
  source: string;
  first_contact_at: string | null;
  last_activity_at: string;
  last_run_id: string | null;
  notes: string | null;
};

const toCompany = (r: CompanyRow): Company => ({
  id: r.id,
  name: r.name,
  domain: r.domain,
  website: r.website,
  category: r.category,
  status: r.status,
  source: r.source,
  firstContactAt: r.first_contact_at,
  lastActivityAt: r.last_activity_at,
  lastRunId: r.last_run_id,
  notes: r.notes,
});

export function listCompanies(): Company[] {
  return (db.prepare("SELECT * FROM outreach_companies ORDER BY last_activity_at DESC").all() as CompanyRow[]).map(toCompany);
}

export function findCompany(name: string, domain: string | null): Company | null {
  if (domain) {
    const r = db.prepare("SELECT * FROM outreach_companies WHERE domain = ?").get(domain) as CompanyRow | undefined;
    if (r) return toCompany(r);
  }
  const norm = name.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!norm) return null;
  const all = db.prepare("SELECT * FROM outreach_companies").all() as CompanyRow[];
  const hit = all.find((c) => c.name.toLowerCase().replace(/[^a-z0-9]/g, "") === norm);
  return hit ? toCompany(hit) : null;
}

/** Status precedence: never downgrade an "emailed" company back to "drafted". */
const RANK: Record<string, number> = { researched: 1, drafted: 2, emailed: 3, replied: 4, interview: 5, on_hold: 3, rejected: 6 };

export function upsertCompany(c: {
  name: string;
  domain: string | null;
  website?: string | null;
  category?: string | null;
  status: string;
  source: string;
  at?: string;
  runId?: string | null;
  notes?: string | null;
}): Company {
  const existing = findCompany(c.name, c.domain);
  const at = c.at ?? nowIso();
  if (existing) {
    const status = (RANK[c.status] ?? 0) >= (RANK[existing.status] ?? 0) ? c.status : existing.status;
    const first = existing.firstContactAt ?? (c.status === "emailed" ? at : null);
    db.prepare(
      `UPDATE outreach_companies SET name = ?, domain = COALESCE(domain, ?), website = COALESCE(?, website), category = COALESCE(?, category),
       status = ?, first_contact_at = ?, last_activity_at = MAX(last_activity_at, ?), last_run_id = COALESCE(?, last_run_id), notes = COALESCE(?, notes) WHERE id = ?`,
    ).run(existing.name.length >= c.name.length ? existing.name : c.name, c.domain, c.website ?? null, c.category ?? null, status, first, at, c.runId ?? null, c.notes ?? null, existing.id);
    return findCompany(c.name, c.domain)!;
  }
  const id = randomUUID();
  db.prepare(
    `INSERT INTO outreach_companies(id, name, domain, website, category, status, source, first_contact_at, last_activity_at, last_run_id, notes)
     VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, c.name, c.domain, c.website ?? null, c.category ?? null, c.status, c.source, c.status === "emailed" ? at : null, at, c.runId ?? null, c.notes ?? null);
  return findCompany(c.name, c.domain)!;
}

export function setCompanyStatus(id: string, status: string, notes?: string) {
  db.prepare("UPDATE outreach_companies SET status = ?, notes = COALESCE(?, notes), last_activity_at = ? WHERE id = ?").run(status, notes ?? null, nowIso(), id);
}

// ------------------------------------------------------------ drafts

export interface Draft {
  id: string;
  runId: string;
  companyId: string | null;
  companyName: string;
  gmailDraftId: string | null;
  gmailMessageId: string | null;
  threadId: string | null;
  subject: string;
  to: string[];
  cc: string[];
  greeting: string;
  bodyText: string;
  bodyHtml: string;
  template: string | null;
  meta: Record<string, unknown>;
  status: string;
  createdAt: string;
  sentAt: string | null;
}

type DraftRow = {
  id: string;
  run_id: string;
  company_id: string | null;
  company_name: string;
  gmail_draft_id: string | null;
  gmail_message_id: string | null;
  thread_id: string | null;
  subject: string;
  to_json: string;
  cc_json: string;
  greeting: string;
  body_text: string;
  body_html: string;
  template: string | null;
  meta_json: string | null;
  status: string;
  created_at: string;
  sent_at: string | null;
};

const toDraft = (r: DraftRow): Draft => ({
  id: r.id,
  runId: r.run_id,
  companyId: r.company_id,
  companyName: r.company_name,
  gmailDraftId: r.gmail_draft_id,
  gmailMessageId: r.gmail_message_id,
  threadId: r.thread_id,
  subject: r.subject,
  to: parseJson(r.to_json, []),
  cc: parseJson(r.cc_json, []),
  greeting: r.greeting,
  bodyText: r.body_text,
  bodyHtml: r.body_html,
  template: r.template,
  meta: parseJson(r.meta_json, {}),
  status: r.status,
  createdAt: r.created_at,
  sentAt: r.sent_at,
});

export function insertDraft(d: Omit<Draft, "id" | "createdAt" | "sentAt">): Draft {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO outreach_drafts(id, run_id, company_id, company_name, gmail_draft_id, gmail_message_id, thread_id, subject, to_json, cc_json, greeting, body_text, body_html, template, meta_json, status, created_at)
     VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    d.runId,
    d.companyId,
    d.companyName,
    d.gmailDraftId,
    d.gmailMessageId,
    d.threadId,
    d.subject,
    JSON.stringify(d.to),
    JSON.stringify(d.cc),
    d.greeting,
    d.bodyText,
    d.bodyHtml,
    d.template,
    JSON.stringify(d.meta),
    d.status,
    nowIso(),
  );
  return getDraft(id)!;
}

export function getDraft(id: string): Draft | null {
  const r = db.prepare("SELECT * FROM outreach_drafts WHERE id = ?").get(id) as DraftRow | undefined;
  return r ? toDraft(r) : null;
}

export function listDrafts(): Draft[] {
  return (db.prepare("SELECT * FROM outreach_drafts ORDER BY created_at DESC").all() as DraftRow[]).map(toDraft);
}

export function setDraftStatus(id: string, status: string, sentAt?: string) {
  db.prepare("UPDATE outreach_drafts SET status = ?, sent_at = COALESCE(?, sent_at) WHERE id = ?").run(status, sentAt ?? null, id);
}

// ------------------------------------------------------------ sent-mail corpus

export interface SentMail {
  id: string;
  threadId: string | null;
  date: string;
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  attachments: { filename: string; mimeType: string; size: number }[];
  company: string | null;
  domain: string | null;
  category: string | null;
  templateFamily: string | null;
}

type SentRow = {
  id: string;
  thread_id: string | null;
  date: string;
  to_json: string;
  cc_json: string;
  subject: string;
  body: string;
  attachments_json: string;
  company: string | null;
  domain: string | null;
  category: string | null;
  template_family: string | null;
};

const toSent = (r: SentRow): SentMail => ({
  id: r.id,
  threadId: r.thread_id,
  date: r.date,
  to: parseJson(r.to_json, []),
  cc: parseJson(r.cc_json, []),
  subject: r.subject,
  body: r.body,
  attachments: parseJson(r.attachments_json, []),
  company: r.company,
  domain: r.domain,
  category: r.category,
  templateFamily: r.template_family,
});

export function upsertSent(m: SentMail) {
  db.prepare(
    `INSERT INTO outreach_sent(id, thread_id, date, to_json, cc_json, subject, body, attachments_json, company, domain, category, template_family)
     VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET body = excluded.body, subject = excluded.subject`,
  ).run(m.id, m.threadId, m.date, JSON.stringify(m.to), JSON.stringify(m.cc), m.subject, m.body, JSON.stringify(m.attachments), m.company, m.domain, m.category, m.templateFamily);
}

export function classifySent(id: string, c: { company: string | null; category: string | null; templateFamily: string | null }) {
  db.prepare("UPDATE outreach_sent SET company = ?, category = ?, template_family = ? WHERE id = ?").run(c.company, c.category, c.templateFamily, id);
}

export function listSent(): SentMail[] {
  return (db.prepare("SELECT * FROM outreach_sent ORDER BY date DESC").all() as SentRow[]).map(toSent);
}

export function countSent(): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM outreach_sent").get() as { n: number }).n;
}

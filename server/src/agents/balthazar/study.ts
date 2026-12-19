import { callClaude } from "../../core/claude.js";
import { kvSet } from "../../core/db.js";
import type { RunHandler } from "../../core/runs.js";
import { nowIso } from "../../core/time.js";
import * as gmail from "../../integrations/google/gmail.js";
import { googleStatus } from "../../integrations/google/oauth.js";
import { loadProfile, playbookIsExample, readPlaybook, writeStyleGuide } from "./profile.js";
import { STUDY_SYSTEM, studyPrompt } from "./prompts.js";
import { studySchema, type StudyResult } from "./schemas.js";
import { bareEmail, classifySent, domainOf, isCompanyDomain, listSent, upsertCompany, upsertSent } from "./store.js";

/**
 * Study: read every email the owner SENT under their outreach label, keep a
 * private local copy, import those companies into the ledger (so Balthazar never
 * writes to them twice), then distill a style guide from the real emails.
 * Read-only on Gmail.
 */

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

/** "Exploring Opportunities at Acme" -> Acme. Falls back to the domain. */
function companyFromSubject(subject: string, domain: string | null): string | null {
  const m = subject.match(/(?:\bat|\bwith(?: the)?|[\u2014\u2013-]|:)\s+([A-Z0-9][\w.&' ]{1,40}?)(?:\s+team)?\s*$/i);
  if (m) return m[1].trim();
  if (domain) return domain.split(".")[0].replace(/^\w/, (c) => c.toUpperCase());
  return null;
}

export const studyRun: RunHandler = async (ctx) => {
  const profile = loadProfile();
  if (!googleStatus().connected) throw new Error("Connect Gmail first.");

  // ---------------------------------------------------------------- collect
  ctx.stage("collect", `Finding your "${profile.gmail.studyLabel}" label`, "library");
  const label = await gmail.findLabel(profile.gmail.studyLabel);
  if (!label) {
    const names = (await gmail.listLabels()).filter((l) => l.type === "user").map((l) => l.name);
    throw new Error(`No Gmail label named "${profile.gmail.studyLabel}". Your labels: ${names.join(", ") || "(none)"}. Set gmail.studyLabel in profile.json.`);
  }
  const ids = await gmail.listMessageIds(`label:${label.name.replace(/\s+/g, "-")} in:sent`, 1000);
  ctx.log("log", `"${label.name}" holds ${ids.length} sent message${ids.length === 1 ? "" : "s"}`);
  if (!ids.length) throw new Error(`Found no sent mail under "${label.name}".`);

  ctx.stage("read", `Reading ${ids.length} emails you sent`, "library");
  let done = 0;
  const messages = await mapLimit(ids, 6, async (id) => {
    const m = await gmail.getMessage(id);
    done++;
    if (done % 10 === 0 || done === ids.length) ctx.presence("library", `Reading your sent mail (${done}/${ids.length})`);
    return m;
  });
  const sent = messages.filter((m) => m.labelIds.includes("SENT") && m.text.trim().length > 40);

  let imported = 0;
  for (const m of sent) {
    const to = m.to.map(bareEmail);
    const cc = m.cc.map(bareEmail);
    const domain = [...to, ...cc].map(domainOf).find(isCompanyDomain) ?? null;
    const company = companyFromSubject(m.subject, domain);
    upsertSent({
      id: m.id,
      threadId: m.threadId,
      date: m.date,
      to,
      cc,
      subject: m.subject,
      body: m.text,
      attachments: m.attachments,
      company,
      domain,
      category: null,
      templateFamily: null,
    });
    if (company || domain) {
      upsertCompany({ name: company ?? domain!, domain, status: "emailed", source: "study", at: m.date });
      imported++;
    }
  }
  ctx.log("result", `Kept ${sent.length} emails locally and recorded ${imported} companies as already emailed`);
  const attachments = [...new Set(sent.flatMap((m) => m.attachments.map((a) => a.filename)))];
  if (attachments.length) ctx.log("log", `Attachments you used: ${attachments.join(", ")}`);

  // ---------------------------------------------------------------- distill
  const playbook = readPlaybook();
  if (playbookIsExample(playbook)) ctx.log("warn", "Your playbook is still the example; the style guide will lean on your emails alone.");
  ctx.stage("distill", "Learning your voice from what you actually sent", "library");
  const corpus = listSent();
  const res = await callClaude<StudyResult>({
    system: STUDY_SYSTEM,
    prompt: studyPrompt(playbook, corpus),
    schema: studySchema,
    model: profile.models.compose,
    effort: "high",
    signal: ctx.signal,
    timeoutMs: 15 * 60_000,
  });

  const header = `<!-- Written by Balthazar on ${nowIso()} from ${corpus.length} sent emails. Edit freely; re-running Study overwrites it. -->\n\n`;
  writeStyleGuide(header + res.output.style_guide_markdown);
  for (const c of res.output.classifications) {
    const m = corpus.find((x) => x.id === c.id);
    if (!m) continue;
    classifySent(c.id, { company: c.company, category: c.category, templateFamily: c.template_family });
    upsertCompany({ name: c.company, domain: m.domain, category: c.category, status: "emailed", source: "study", at: m.date });
  }
  for (const o of res.output.observations) ctx.log("thought", o);
  kvSet("balthazar.study", { at: nowIso(), emails: corpus.length, observations: res.output.observations, attachments });

  ctx.stage("report", "Style guide written", "lounge");
  ctx.log("result", `Learned from ${corpus.length} emails. ${res.output.observations.length} observations for you to review.`);
  return { output: { emails: corpus.length, imported, observations: res.output.observations, attachments } };
};

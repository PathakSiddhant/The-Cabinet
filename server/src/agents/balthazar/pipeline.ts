import { readFileSync } from "node:fs";
import { callClaude, type ClaudeToolEvent } from "../../core/claude.js";
import type { RunContext, RunHandler } from "../../core/runs.js";
import { formatLocal } from "../../core/time.js";
import * as gmail from "../../integrations/google/gmail.js";
import { buildMime, toBase64Url } from "../../integrations/google/mime.js";
import { googleStatus } from "../../integrations/google/oauth.js";
import { loadProfile, paths, playbookIsExample, readPlaybook, readStyleGuide, signature } from "./profile.js";
import { COMPOSE_SYSTEM, RESEARCH_SYSTEM, composePrompt, researchPrompt, revisePrompt, type ParsedContact } from "./prompts.js";
import { checkEmail, scrubDashes } from "./qc.js";
import { composeSchema, researchSchema, type ComposedEmail, type ResearchPack } from "./schemas.js";
import { bareEmail, domainOf, findCompany, insertDraft, isCompanyDomain, listSent, upsertCompany, type SentMail } from "./store.js";

export interface BriefInput {
  company: string;
  website: string | null;
  contactsRaw: string;
  notes: string | null;
  /** Skip the duplicate-outreach stop (owner explicitly chose "draft anyway"). */
  force?: boolean;
}

export interface OutreachOutput {
  company: string;
  research?: ResearchPack;
  email?: ComposedEmail;
  qc?: { errors: string[]; warnings: string[]; wordCount: number; rounds: number };
  draftId?: string;
  gmailDraftId?: string;
  duplicate?: { reason: string; matches: { subject: string; date: string; to: string[] }[] };
  timings: Record<string, number>;
}

/** Pull every email address out of whatever the owner pasted (Apollo rows, signatures, CSV) with its line as context. */
export function parseContacts(raw: string): ParsedContact[] {
  const out = new Map<string, ParsedContact>();
  const lines = raw.split(/\r?\n/);
  const re = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  lines.forEach((line, i) => {
    for (const m of line.matchAll(re)) {
      const email = m[0].toLowerCase().replace(/\.$/, "");
      if (out.has(email)) continue;
      // Context: this line plus a neighbouring line when the line is only the address.
      let context = line.replace(m[0], "").replace(/[|,;\t<>()]+/g, " ").replace(/\s+/g, " ").trim();
      if (context.length < 3) context = [lines[i - 1], lines[i - 2]].filter(Boolean).join(" / ").trim();
      out.set(email, { email, context: context.slice(0, 200) });
    }
  });
  return [...out.values()];
}

function toolLogger(ctx: RunContext) {
  return (e: ClaudeToolEvent) => {
    if (e.kind === "tool_use") ctx.log("tool", e.summary, { tool: e.name, input: e.input });
    else if (e.kind === "text") ctx.log("thought", e.summary);
  };
}

/** Pick sent emails that look most like this company so the voice matches. */
function pickExamples(category: string, max = 3): SentMail[] {
  const sent = listSent().filter((m) => m.body.length > 400 && !/follow/i.test(m.templateFamily ?? ""));
  const same = sent.filter((m) => m.category === category);
  const rest = sent.filter((m) => m.category !== category);
  return [...same, ...rest].slice(0, max);
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function renderEmail(email: ComposedEmail) {
  const sig = signature();
  const text = [email.greeting, ...email.paragraphs].join("\n\n") + "\n\n" + sig.text;
  const html =
    `<div dir="ltr">` +
    [email.greeting, ...email.paragraphs].map((p) => escapeHtml(p).replace(/\n/g, "<br>")).join("<br><br>") +
    `<br><br>${sig.html}</div>`;
  return { text, html };
}

export const outreachRun: RunHandler = async (ctx) => {
  const input = ctx.run.input as BriefInput;
  const profile = loadProfile();
  const timings: Record<string, number> = {};
  const out: OutreachOutput = { company: input.company, timings };
  const t = () => Date.now();

  // ---------------------------------------------------------------- 1. intake
  ctx.stage("intake", `Reading the brief for ${input.company}`, "desk");
  const contacts = parseContacts(input.contactsRaw);
  if (!contacts.length) throw new Error("No email addresses found in the pasted contacts. Paste at least one address.");
  const playbook = readPlaybook();
  if (!playbook.trim() || playbookIsExample(playbook)) throw new Error("Balthazar's playbook is still the blank example. Fill in data/agents/balthazar/playbook.md first.");
  if (!googleStatus().connected) throw new Error("Gmail is not connected. Connect it from the Cabinet's settings first.");
  ctx.log("log", `Found ${contacts.length} contact${contacts.length > 1 ? "s" : ""}: ${contacts.map((c) => c.email).join(", ")}`);
  const givenDomain = domainOf(input.website) ?? contacts.map((c) => domainOf(c.email)).find(isCompanyDomain) ?? null;

  // ---------------------------------------------------------------- 2. ledger
  ctx.stage("ledger", "Checking the ledger for earlier outreach", "archive");
  let s = t();
  if (!input.force) {
    const matches: { subject: string; date: string; to: string[] }[] = [];
    const known = findCompany(input.company, givenDomain);
    if (known && ["emailed", "replied", "interview", "rejected", "drafted"].includes(known.status)) {
      matches.push({ subject: `Ledger: ${known.name} is marked "${known.status}"`, date: known.lastActivityAt, to: [] });
    }
    const domains = [...new Set([givenDomain, ...contacts.map((c) => domainOf(c.email))].filter((d): d is string => isCompanyDomain(d)))];
    if (domains.length) {
      const q = `(in:sent OR in:drafts) (${domains.map((d) => `to:${d} OR cc:${d}`).join(" OR ")})`;
      const ids = await gmail.listMessageIds(q, 10);
      for (const id of ids.slice(0, 5)) {
        const m = await gmail.getMessageMeta(id);
        matches.push({ subject: m.subject, date: m.date, to: m.to });
      }
    }
    if (matches.length) {
      out.duplicate = {
        reason: `Looks like ${input.company} was already contacted. Balthazar stopped so you can decide.`,
        matches,
      };
      ctx.log(
        "warn",
        `Possible duplicate outreach: ${matches
          .slice(0, 3)
          .map((m) => `"${m.subject}" (${formatLocal(m.date)})`)
          .join("; ")}`,
        out.duplicate,
      );
      ctx.presence("archive", `Paused on ${input.company}: already contacted?`, "waiting");
      timings.ledger = t() - s;
      return { status: "waiting", output: out };
    }
    ctx.log("log", "No earlier outreach found in the ledger or in Gmail");
  } else {
    ctx.log("log", "Duplicate check skipped: you chose to draft anyway");
  }
  timings.ledger = t() - s;

  // ---------------------------------------------------------------- 3. research
  ctx.stage("research", `Researching ${input.company}`, "desk");
  s = t();
  const research = await callClaude<ResearchPack>({
    system: RESEARCH_SYSTEM,
    prompt: researchPrompt({ company: input.company, website: input.website, contacts, notes: input.notes }, playbook),
    schema: researchSchema,
    tools: ["WebSearch", "WebFetch"],
    model: profile.models.research,
    effort: "medium",
    signal: ctx.signal,
    timeoutMs: 10 * 60_000,
    onEvent: toolLogger(ctx),
  });
  out.research = research.output;
  timings.research = t() - s;
  ctx.log("result", research.output.product_summary, {
    category: research.output.category,
    stage: research.output.stage,
    searches: research.webSearches,
    pages: research.webFetches,
  });
  for (const r of research.output.risks) ctx.log("warn", r);
  const companyDomain = domainOf(research.output.domain) ?? givenDomain;
  upsertCompany({
    name: research.output.company_name || input.company,
    domain: companyDomain,
    website: research.output.official_website,
    category: research.output.category,
    status: "researched",
    source: "agent",
    runId: ctx.run.id,
  });

  // ---------------------------------------------------------------- 4. compose
  ctx.stage("compose", `Writing to ${input.company}`, "writing");
  s = t();
  const examples = pickExamples(research.output.category);
  if (examples.length) ctx.log("log", `Matching your voice from ${examples.length} similar email${examples.length > 1 ? "s" : ""} you sent (${examples.map((e) => e.company ?? e.subject).join(", ")})`);
  const base = composePrompt({
    playbook,
    styleGuide: readStyleGuide(),
    examples,
    research: research.output,
    contacts,
    profile,
    notes: input.notes,
  });
  let email = (
    await callClaude<ComposedEmail>({
      system: COMPOSE_SYSTEM,
      prompt: base,
      schema: composeSchema,
      model: profile.models.compose,
      effort: "high",
      signal: ctx.signal,
      onEvent: toolLogger(ctx),
    })
  ).output;
  timings.compose = t() - s;
  ctx.log("log", `First draft: ${email.template}. ${email.template_reason}`);

  // ---------------------------------------------------------------- 5. review
  ctx.stage("review", "Checking the draft against your rules", "inspection");
  s = t();
  if (profile.rules.ccEveryone) {
    // The owner wants every pasted contact on the email: To is the model's pick, everyone else goes in CC.
    const to0 = email.to[0]?.toLowerCase();
    email = { ...email, cc: contacts.map((c) => c.email).filter((a) => a.toLowerCase() !== to0) };
  }
  const qcCtx = { allowed: contacts.map((c) => c.email), companyDomain, profile, ownerName: profile.owner };
  let qc = checkEmail(email, qcCtx);
  let rounds = 0;
  while (qc.errors.length && rounds < 2) {
    rounds++;
    ctx.log("warn", `Rewrite ${rounds}: ${qc.errors.join(" ")}`);
    ctx.presence("writing", `Rewriting the ${input.company} draft (${qc.errors.length} issue${qc.errors.length > 1 ? "s" : ""})`);
    email = (
      await callClaude<ComposedEmail>({
        system: COMPOSE_SYSTEM,
        prompt: revisePrompt(email, qc.errors, base),
        schema: composeSchema,
        model: profile.models.compose,
        effort: "high",
        signal: ctx.signal,
      })
    ).output;
    ctx.presence("inspection", "Checking the rewrite");
    qc = checkEmail(email, qcCtx);
  }
  // Mechanical fixes that never need a model.
  if (qc.errors.some((e) => e.includes("dash"))) {
    email = { ...email, subject: scrubDashes(email.subject), greeting: scrubDashes(email.greeting), paragraphs: email.paragraphs.map(scrubDashes) };
    qc = checkEmail(email, qcCtx);
  }
  if (profile.rules.ccEveryone) {
    const to0 = email.to[0]?.toLowerCase();
    email = { ...email, cc: contacts.map((c) => c.email).filter((a) => a.toLowerCase() !== to0) };
  }
  timings.review = t() - s;
  out.email = email;
  out.qc = { ...qc, rounds };
  if (qc.errors.length) {
    ctx.log("error", `The draft still breaks ${qc.errors.length} rule${qc.errors.length > 1 ? "s" : ""} after ${rounds} rewrites, so it was not saved to Gmail: ${qc.errors.join(" ")}`);
    return { status: "failed", output: out };
  }
  ctx.log("log", `Passed every check: ${qc.wordCount} words, To ${email.to[0]}${email.cc.length ? `, CC ${email.cc.join(", ")}` : ""}`);
  for (const w of qc.warnings) ctx.log("warn", w);

  // ---------------------------------------------------------------- 6. draft
  ctx.stage("draft", "Filing the draft in Gmail", "mailroom");
  s = t();
  const rendered = renderEmail(email);
  const resume = readFileSync(paths.resume());
  const raw = buildMime({
    to: email.to,
    cc: email.cc,
    subject: email.subject,
    text: rendered.text,
    html: rendered.html,
    attachments: [{ filename: profile.resume.attachAs, mimeType: "application/pdf", content: resume }],
  });
  const created = await gmail.createDraft(toBase64Url(raw));
  ctx.log("log", `Draft saved in Gmail with ${profile.resume.attachAs} attached`);
  const label = await gmail.findLabel(profile.gmail.draftLabel);
  if (label) {
    await gmail.addLabels(created.messageId, [label.id]);
    ctx.log("log", `Labelled "${label.name}"`);
  } else {
    ctx.log("warn", `Gmail label "${profile.gmail.draftLabel}" was not found, so the draft is unlabelled. Create it or fix gmail.draftLabel in profile.json.`);
  }
  const company = upsertCompany({
    name: research.output.company_name || input.company,
    domain: companyDomain,
    category: research.output.category,
    status: "drafted",
    source: "agent",
    runId: ctx.run.id,
  });
  const draft = insertDraft({
    runId: ctx.run.id,
    companyId: company.id,
    companyName: company.name,
    gmailDraftId: created.draftId,
    gmailMessageId: created.messageId,
    threadId: created.threadId,
    subject: email.subject,
    to: email.to,
    cc: email.cc,
    greeting: email.greeting,
    bodyText: rendered.text,
    bodyHtml: rendered.html,
    template: email.template,
    meta: {
      templateReason: email.template_reason,
      proofPoints: email.proof_points,
      routingReason: email.routing_reason,
      fit: email.fit_assessment,
      flags: email.flags,
      warnings: qc.warnings,
      wordCount: qc.wordCount,
      category: research.output.category,
      label: label?.name ?? null,
    },
    status: "drafted",
  });
  out.draftId = draft.id;
  out.gmailDraftId = created.draftId;
  timings.draft = t() - s;

  // ---------------------------------------------------------------- 7. report
  ctx.stage("report", `Draft for ${company.name} is ready for you`, "mailroom");
  ctx.log("result", `Ready in Gmail Drafts: "${email.subject}" to ${email.to[0]}${email.cc.length ? ` (CC ${email.cc.join(", ")})` : ""}. Nothing was sent.`, {
    draftId: draft.id,
  });
  return { status: "done", output: out };
};

export function briefTitle(b: BriefInput) {
  return `Outreach: ${b.company}`;
}

export { bareEmail };

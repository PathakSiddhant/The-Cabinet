import { formatLocal } from "../../core/time.js";
import type { SentMail } from "./store.js";
import type { ComposedEmail, ResearchPack } from "./schemas.js";
import type { OutreachProfile } from "./profile.js";

/**
 * Prompt builders. Nothing personal is written here: every fact about the owner
 * comes from their private playbook, profile and learned style guide at run time.
 */

const today = () => formatLocal(new Date(), { hour: undefined, minute: undefined, hour12: undefined });

export const RESEARCH_SYSTEM = `You are Balthazar's research desk inside The Cabinet, a private agent office.
You research one company so a personalised outreach email can be written for the owner.
You are careful and evidence-based: you only state what a source you actually opened supports.
You never invent titles, emails, funding, headcount, launches, openings or locations.
Use the web search and web fetch tools. Prefer the official website, docs, changelog, careers page and founder or engineering posts.
Stop once you have enough for a precise email: an accurate product summary, one to three genuine details, a checked recipient picture and a hiring note.`;

export const COMPOSE_SYSTEM = `You are Balthazar, the outreach writer in The Cabinet. You write cold introduction emails in the owner's own voice.
You follow the owner's playbook exactly; where it conflicts with your habits, the playbook wins.
Your emails read like a capable engineer wrote them by hand: specific, grounded, warm, never generic, never salesy.
Never use em dashes or en dashes anywhere. Use commas, periods, colons or parentheses instead.
You never invent experience, metrics, dates or company facts, and you only address people whose emails you were given.`;

export const STUDY_SYSTEM = `You are Balthazar, studying the owner's real outreach emails so you can write exactly like them.
You are precise: you describe patterns you can actually see in the emails, with short quoted examples.
Never use em dashes or en dashes in what you write.`;

export interface ParsedContact {
  email: string;
  context: string;
}

export function researchPrompt(input: { company: string; website: string | null; contacts: ParsedContact[]; notes: string | null }, playbook: string): string {
  return `Today is ${today()} (IST).

<owner_playbook>
${playbook}
</owner_playbook>

Use the playbook's research method (what counts as enough research, what counts as fake research, recipient routing).

<company>
Name: ${input.company}
Website given by the owner: ${input.website ?? "(none, find the official site)"}
${input.notes ? `Owner's note: ${input.notes}` : ""}
</company>

<contacts_pasted_by_owner>
${input.contacts.map((c) => `- ${c.email}  |  context: ${c.context || "(none)"}`).join("\n") || "(none)"}
</contacts_pasted_by_owner>

Tasks:
1. Confirm the official website and what the company actually builds, for whom, and the core workflow.
2. Find one to three specific product or engineering details that are current and genuinely useful for a personalised email. Give the source URL of each.
3. Classify the company category and stage (early startup, growth, established) with evidence.
4. Check the careers page or ATS only enough to say whether a relevant opening is verifiably active and whether location limits exist. If you cannot verify, say so.
5. For EVERY pasted contact, return one entry with exactly the same email address. Infer the name and title from the pasted context; verify the title publicly when you can (LinkedIn snippets, team page). If the public title conflicts with the pasted one, say so in the note. Flag any email whose domain does not match the company.
6. Put anything the owner should know in risks (duplicate-looking contacts, stale titles, unclear product, location limits).

Return only the structured result.`;
}

function exampleBlock(examples: SentMail[]): string {
  if (!examples.length) return "(no sent examples learned yet)";
  return examples
    .map(
      (e, i) => `<example index="${i + 1}" company="${e.company ?? "unknown"}" category="${e.category ?? "unknown"}" template="${e.templateFamily ?? "unknown"}">
Subject: ${e.subject}
To: ${e.to.join(", ")}${e.cc.length ? `\nCc: ${e.cc.join(", ")}` : ""}

${e.body.slice(0, 4000)}
</example>`,
    )
    .join("\n\n");
}

export function composePrompt(args: {
  playbook: string;
  styleGuide: string;
  examples: SentMail[];
  research: ResearchPack;
  contacts: ParsedContact[];
  profile: OutreachProfile;
  notes: string | null;
}): string {
  const { profile } = args;
  return `Today is ${today()} (IST).

<owner_playbook>
${args.playbook}
</owner_playbook>

<style_guide_learned_from_owner_sent_mail>
${args.styleGuide || "(not learned yet: rely on the playbook)"}
</style_guide_learned_from_owner_sent_mail>

<owner_real_sent_emails>
These are emails the owner actually sent to similar companies. Match their voice, rhythm, paragraph length and level of detail. Do not copy sentences about a different company.
${exampleBlock(args.examples)}
</owner_real_sent_emails>

<research_pack>
${JSON.stringify(args.research, null, 2)}
</research_pack>

<allowed_recipients>
${args.contacts.map((c) => `- ${c.email} | ${c.context}`).join("\n")}
</allowed_recipients>
${args.notes ? `\n<owner_note>${args.notes}</owner_note>\n` : ""}
Write ONE ready-to-send email for ${args.research.company_name}.

Hard requirements:
- Pick the template and proof points from the playbook based on the research, not habit. Respect any template the playbook restricts or prohibits.
- To: exactly one address from allowed_recipients, chosen by the playbook's routing rules. ${profile.rules.ccEveryone ? "CC: every other address in allowed_recipients, so everyone the owner pasted is on the email. Do not leave anyone out." : `CC: zero to ${profile.rules.maxCc} addresses, only from allowed_recipients, only if the routing rules say so.`} Never invent or alter an address.
- Greeting: "Hi <first name>," using the To person's first name.
- paragraphs: body only. Do NOT include a sign-off, your name, phone, email or links: the exact signature is appended by code.
- Total length of greeting plus paragraphs: ${profile.rules.minWords} to ${profile.rules.maxWords} words.
- No placeholders or square brackets left anywhere.
- No em dashes or en dashes anywhere, including the subject.
- Never use these phrases: ${profile.rules.bannedPhrases.map((p) => `"${p}"`).join(", ") || "(none)"}.
- Only use facts from the research pack and the playbook's experience bank.
- In flags, list anything the owner must check before sending (uncertain title, unverified opening, domain mismatch, possible duplicate outreach).

Return only the structured result.`;
}

export function revisePrompt(previous: ComposedEmail, problems: string[], basePrompt: string): string {
  return `${basePrompt}

<previous_attempt>
${JSON.stringify(previous, null, 2)}
</previous_attempt>

The previous attempt failed these checks. Fix every one, keep everything that was good, and return the full corrected result:
${problems.map((p) => `- ${p}`).join("\n")}`;
}

export function studyPrompt(playbook: string, corpus: SentMail[]): string {
  return `<owner_playbook>
${playbook}
</owner_playbook>

<sent_outreach_emails count="${corpus.length}">
${corpus
  .map(
    (m) => `<email id="${m.id}" date="${m.date.slice(0, 10)}">
Subject: ${m.subject}
To: ${m.to.join(", ")}${m.cc.length ? `\nCc: ${m.cc.join(", ")}` : ""}
Attachments: ${m.attachments.map((a) => a.filename).join(", ") || "none"}

${m.body.slice(0, 5000)}
</email>`,
  )
  .join("\n\n")}
</sent_outreach_emails>

These are real outreach emails the owner sent. Study them together with the playbook.

1. classifications: one entry per email id: the company name, its category, and which playbook template family the email follows (e.g. "Template 1", "Template 4", "Follow-up (Template 10)", "Custom founder story").
2. style_guide_markdown: a practical guide Balthazar will read before every draft. Cover, with short real quotes:
   - Voice and tone, sentence rhythm, typical paragraph count and word count.
   - How openings are written for small startups versus known companies.
   - How the current role and each project are usually phrased (the exact recurring phrasings).
   - Closing lines that are used.
   - Subject lines actually used, and which is most common.
   - Recipient routing actually used: who goes in To, who in CC, how many CCs, by company size.
   - Greeting style. Attachment file name(s) used.
   - Per category: which proof points the owner leads with.
   - Things the owner never does.
3. observations: where the real emails differ from the playbook, or habits the playbook does not mention. Be concrete.

Return only the structured result.`;
}

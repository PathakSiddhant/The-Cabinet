import type { ComposedEmail } from "./schemas.js";
import type { OutreachProfile } from "./profile.js";
import { bareEmail, domainOf } from "./store.js";

/**
 * Deterministic quality gate. The model writes; this code decides whether the
 * draft is allowed anywhere near Gmail. Errors trigger a rewrite, warnings are
 * shown to the owner on the draft.
 */

export interface QcResult {
  errors: string[];
  warnings: string[];
  wordCount: number;
}

const DASHES = /[\u2012\u2013\u2014\u2015\u2212]/;

export function countWords(s: string) {
  return (s.match(/[A-Za-z0-9\u00C0-\u024F'’.%+-]+/g) ?? []).length;
}

export function checkEmail(email: ComposedEmail, ctx: { allowed: string[]; companyDomain: string | null; profile: OutreachProfile; ownerName: string }): QcResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const { profile } = ctx;
  const allowed = new Set(ctx.allowed.map(bareEmail));
  const body = [email.greeting, ...email.paragraphs].join("\n\n");
  const all = `${email.subject}\n${body}`;

  // Recipients
  const to = email.to.map(bareEmail);
  const cc = email.cc.map(bareEmail);
  if (to.length !== 1) errors.push(`To must contain exactly one address (got ${to.length}).`);
  for (const a of [...to, ...cc]) {
    if (!allowed.has(a)) errors.push(`Recipient ${a} was not in the contacts the owner pasted. Use only those addresses, exactly as given.`);
  }
  if (!profile.rules.ccEveryone && cc.length > profile.rules.maxCc) errors.push(`Too many CCs (${cc.length}); the maximum is ${profile.rules.maxCc}.`);
  if (to[0] && cc.includes(to[0])) errors.push("The To address is also in CC.");
  if (new Set(cc).size !== cc.length) errors.push("CC has duplicate addresses.");
  if (ctx.companyDomain) {
    for (const a of [...to, ...cc]) {
      const d = domainOf(a);
      if (d && d !== ctx.companyDomain && !d.endsWith("." + ctx.companyDomain) && !ctx.companyDomain.endsWith("." + d)) {
        warnings.push(`${a} is not on the company domain (${ctx.companyDomain}). Check it is the right company.`);
      }
    }
  }

  // Content
  if (!email.subject.trim()) errors.push("Subject is empty.");
  if (DASHES.test(all)) errors.push("Contains an em dash or en dash. Rewrite those sentences with commas, periods, colons or parentheses.");
  const lower = all.toLowerCase();
  for (const phrase of profile.rules.bannedPhrases) {
    if (phrase && lower.includes(phrase.toLowerCase())) errors.push(`Uses a banned phrase: "${phrase}".`);
  }
  if (/\[[^\]\n]{1,80}\]/.test(all)) errors.push("Contains a square-bracket placeholder. Fill it in or remove it.");
  if (/\{\{|\}\}|<[A-Z_ ]{3,}>/.test(all)) errors.push("Contains template markup.");
  if (/i('|’)?m (very )?interested in the .{1,60} (role|position)/i.test(body)) errors.push("Names a specific role. Keep the introduction open-ended unless the owner asked for a role.");

  const words = countWords(body);
  if (words < profile.rules.minWords) errors.push(`Too short: ${words} words (minimum ${profile.rules.minWords}).`);
  if (words > profile.rules.maxWords) errors.push(`Too long: ${words} words (maximum ${profile.rules.maxWords}).`);
  if (email.paragraphs.length < 3) errors.push("Needs at least three body paragraphs.");
  if (email.paragraphs.length > 7) warnings.push(`${email.paragraphs.length} paragraphs is on the long side.`);

  // The signature is appended by code; the model must not write one.
  const last = (email.paragraphs.at(-1) ?? "").trim();
  const ownerFirst = ctx.ownerName.split(/\s+/)[0]?.toLowerCase();
  if (/^(best|regards|thanks|cheers|warm regards|kind regards|sincerely)[,!.]?$/im.test(last) || (ownerFirst && last.toLowerCase() === ctx.ownerName.toLowerCase())) {
    errors.push("The last paragraph is a sign-off. Remove it: the signature is appended automatically.");
  }
  for (const line of profile.signature.lines) {
    if (line.length > 6 && /[@+\d]/.test(line) && body.includes(line)) errors.push("The body repeats contact details from the signature. Remove them.");
  }

  if (!/^(hi|hello|hey|dear)\b/i.test(email.greeting.trim())) warnings.push(`Unusual greeting: "${email.greeting}".`);
  if (/template\s*8/i.test(email.template)) errors.push("Template 8 is prohibited by the playbook.");

  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)], wordCount: words };
}

/** Last-resort safety net: if a dash survives every rewrite, replace it with a comma. */
export function scrubDashes(s: string) {
  return s.replace(/\s*[\u2013\u2014\u2015]\s*/g, ", ").replace(/[\u2012\u2212]/g, "-");
}

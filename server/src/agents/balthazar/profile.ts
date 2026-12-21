import { copyFileSync, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { agentDataDir, readJson } from "../../config.js";

/**
 * Balthazar's private material. All of it lives in data/agents/balthazar/ (git-ignored):
 *
 *   profile.json     who you are, signature, resume file, Gmail label, rules
 *   playbook.md      your outreach playbook: experience bank, templates, routing rules
 *   resume.pdf       the resume attached to every draft
 *   style-guide.md   written by Balthazar after studying your sent mail
 *
 * The repo ships only blank examples (./examples) that setup copies in on first run.
 */

export const AGENT_DIR = agentDataDir("balthazar");
const EXAMPLES = path.join(path.dirname(fileURLToPath(import.meta.url)), "examples");

export interface OutreachProfile {
  owner: string;
  signature: { signoff: string; lines: string[]; links: { label: string; url: string }[] };
  resume: { file: string; attachAs: string };
  gmail: { draftLabel: string; studyLabel: string };
  rules: { bannedPhrases: string[]; minWords: number; maxWords: number; maxCc: number; ccEveryone: boolean };
  models: { research: string; compose: string };
  concurrency: number;
}

const DEFAULTS: OutreachProfile = {
  owner: "",
  signature: { signoff: "Best,", lines: [], links: [] },
  resume: { file: "resume.pdf", attachAs: "Resume.pdf" },
  gmail: { draftLabel: "Applied", studyLabel: "Applied" },
  rules: { bannedPhrases: [], minWords: 170, maxWords: 440, maxCc: 2, ccEveryone: false },
  models: { research: "sonnet", compose: "opus" },
  concurrency: 2,
};

export const paths = {
  profile: path.join(AGENT_DIR, "profile.json"),
  playbook: path.join(AGENT_DIR, "playbook.md"),
  styleGuide: path.join(AGENT_DIR, "style-guide.md"),
  resume: () => path.join(AGENT_DIR, loadProfile().resume.file),
};

/** First run: copy the blank examples into data/ so the owner has something to fill in. */
export function ensureProfileFiles() {
  if (!existsSync(paths.profile)) copyFileSync(path.join(EXAMPLES, "profile.example.json"), paths.profile);
  if (!existsSync(paths.playbook)) copyFileSync(path.join(EXAMPLES, "playbook.example.md"), paths.playbook);
}

export function loadProfile(): OutreachProfile {
  const p = readJson<Partial<OutreachProfile>>(paths.profile, {});
  return {
    ...DEFAULTS,
    ...p,
    signature: { ...DEFAULTS.signature, ...(p.signature ?? {}) },
    resume: { ...DEFAULTS.resume, ...(p.resume ?? {}) },
    gmail: { ...DEFAULTS.gmail, ...(p.gmail ?? {}) },
    rules: { ...DEFAULTS.rules, ...(p.rules ?? {}) },
    models: { ...DEFAULTS.models, ...(p.models ?? {}) },
  };
}

export function readPlaybook(): string {
  return existsSync(paths.playbook) ? readFileSync(paths.playbook, "utf8") : "";
}

export function readStyleGuide(): string {
  return existsSync(paths.styleGuide) ? readFileSync(paths.styleGuide, "utf8") : "";
}

export function writeStyleGuide(md: string) {
  writeFileSync(paths.styleGuide, md, "utf8");
}

/** The playbook is still the untouched example if it contains this marker. */
export function playbookIsExample(text = readPlaybook()) {
  return text.includes("CABINET-EXAMPLE-PLAYBOOK");
}

export function resumeInfo(): { exists: boolean; bytes: number; modified: string | null } {
  const file = paths.resume();
  if (!existsSync(file)) return { exists: false, bytes: 0, modified: null };
  const s = statSync(file);
  return { exists: true, bytes: s.size, modified: s.mtime.toISOString() };
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The signature is appended by code, never written by the model, so it is always exact. */
export function signature(profile = loadProfile()): { text: string; html: string } {
  const s = profile.signature;
  const linkText = s.links.filter((l) => l.url).map((l) => `${l.label}: ${l.url}`);
  const text = [s.signoff, ...s.lines, ...(linkText.length ? [linkText.join(" | ")] : [])].join("\n");
  const linksHtml = s.links
    .filter((l) => l.url)
    .map((l) => `<a href="${escapeHtml(l.url)}">${escapeHtml(l.label)}</a>`)
    .join(" | ");
  const html = [escapeHtml(s.signoff), ...s.lines.map(escapeHtml), ...(linksHtml ? [linksHtml] : [])].join("<br>");
  return { text, html };
}

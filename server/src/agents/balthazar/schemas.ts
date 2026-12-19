/** JSON Schemas for Balthazar's structured outputs (passed to the CLI's --json-schema). */

export const CATEGORIES = [
  "voice_ai",
  "customer_support",
  "sales_gtm",
  "agent_platform",
  "backend_infra",
  "ai_coding",
  "workflow_logistics",
  "qa_evals_observability",
  "business_saas_fintech",
  "creative_multimodal",
  "other",
] as const;

export const CATEGORY_LABEL: Record<string, string> = {
  voice_ai: "Voice AI",
  customer_support: "Customer support",
  sales_gtm: "Sales / GTM",
  agent_platform: "Agent platform",
  backend_infra: "Backend / infra",
  ai_coding: "AI coding",
  workflow_logistics: "Workflows / logistics",
  qa_evals_observability: "QA / evals",
  business_saas_fintech: "Business SaaS / fintech",
  creative_multimodal: "Creative / multimodal",
  other: "Other",
};

const str = { type: "string" } as const;

export const researchSchema = {
  type: "object",
  additionalProperties: false,
  required: ["company_name", "official_website", "domain", "product_summary", "details", "category", "stage", "stage_evidence", "hiring", "contacts", "risks", "sources"],
  properties: {
    company_name: str,
    official_website: str,
    domain: { type: "string", description: "The company's primary email/web domain, e.g. example.com" },
    product_summary: { type: "string", description: "One or two accurate sentences: what they build and for whom." },
    details: {
      type: "array",
      maxItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["fact", "why_it_matters", "source_url"],
        properties: { fact: str, why_it_matters: str, source_url: str },
      },
    },
    category: { type: "string", enum: [...CATEGORIES] },
    stage: { type: "string", enum: ["early", "growth", "established", "unknown"] },
    stage_evidence: str,
    hiring: {
      type: "object",
      additionalProperties: false,
      required: ["verified", "summary", "url", "location_note"],
      properties: { verified: { type: "boolean" }, summary: str, url: { type: ["string", "null"] }, location_note: { type: ["string", "null"] } },
    },
    contacts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["email", "name", "given_title", "verified_title", "role", "note"],
        properties: {
          email: str,
          name: str,
          given_title: { type: ["string", "null"] },
          verified_title: { type: ["string", "null"] },
          role: { type: "string", enum: ["ceo_founder", "cto_technical_founder", "engineering_leader", "ai_leader", "recruiter_talent", "hr_general", "other"] },
          note: str,
        },
      },
    },
    risks: { type: "array", items: str, description: "Anything the owner should know: stale titles, domain mismatch, location limits, unclear product." },
    sources: { type: "array", items: str },
  },
} as const;

export interface ResearchPack {
  company_name: string;
  official_website: string;
  domain: string;
  product_summary: string;
  details: { fact: string; why_it_matters: string; source_url: string }[];
  category: (typeof CATEGORIES)[number];
  stage: "early" | "growth" | "established" | "unknown";
  stage_evidence: string;
  hiring: { verified: boolean; summary: string; url: string | null; location_note: string | null };
  contacts: {
    email: string;
    name: string;
    given_title: string | null;
    verified_title: string | null;
    role: string;
    note: string;
  }[];
  risks: string[];
  sources: string[];
}

export const composeSchema = {
  type: "object",
  additionalProperties: false,
  required: ["template", "template_reason", "proof_points", "to", "cc", "routing_reason", "subject", "greeting", "paragraphs", "fit_assessment", "flags"],
  properties: {
    template: { type: "string", description: "Which playbook template or style was used, e.g. 'Template 4'." },
    template_reason: str,
    proof_points: { type: "array", items: str },
    to: { type: "array", items: str, minItems: 1, maxItems: 1 },
    cc: { type: "array", items: str },
    routing_reason: str,
    subject: str,
    greeting: { type: "string", description: "The salutation line only, e.g. 'Hi Priya,'" },
    paragraphs: {
      type: "array",
      items: str,
      description: "Body paragraphs in order. No greeting, no sign-off, no name, no contact details: the signature is appended automatically.",
    },
    fit_assessment: { type: "string", description: "Two or three sentences for the owner: how strong the fit is and why." },
    flags: { type: "array", items: str, description: "Uncertainties the owner should check before sending." },
  },
} as const;

export interface ComposedEmail {
  template: string;
  template_reason: string;
  proof_points: string[];
  to: string[];
  cc: string[];
  routing_reason: string;
  subject: string;
  greeting: string;
  paragraphs: string[];
  fit_assessment: string;
  flags: string[];
}

export const studySchema = {
  type: "object",
  additionalProperties: false,
  required: ["style_guide_markdown", "classifications", "observations"],
  properties: {
    style_guide_markdown: {
      type: "string",
      description: "A practical style guide distilled from the owner's real sent emails, in Markdown.",
    },
    classifications: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "company", "category", "template_family"],
        properties: {
          id: str,
          company: str,
          category: { type: "string", enum: [...CATEGORIES] },
          template_family: str,
        },
      },
    },
    observations: {
      type: "array",
      items: str,
      description: "Places where the real emails differ from the playbook, or patterns the owner may not have written down.",
    },
  },
} as const;

export interface StudyResult {
  style_guide_markdown: string;
  classifications: { id: string; company: string; category: string; template_family: string }[];
  observations: string[];
}

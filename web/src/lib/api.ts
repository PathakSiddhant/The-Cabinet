/** Typed client for the Cabinet server. Same origin in production; proxied by Vite in dev. */

export type RunStatus = "queued" | "running" | "waiting" | "done" | "failed" | "cancelled" | "skipped";

export interface Run {
  id: string;
  agentId: string;
  kind: string;
  title: string;
  status: RunStatus;
  stage: string | null;
  batchId: string | null;
  input: any;
  output: any;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface CabinetEvent {
  id: number;
  runId: string | null;
  agentId: string;
  ts: string;
  stage: string | null;
  type: "stage" | "log" | "tool" | "thought" | "warn" | "error" | "result";
  message: string;
  data?: any;
}

export interface Presence {
  agentId: string;
  mood: "idle" | "working" | "waiting" | "error";
  station: string;
  activity: string;
  runId: string | null;
  since: string;
}

export interface AgentManifest {
  id: string;
  name: string;
  portfolio: string;
  brief: string;
  persona?: {
    seat: number;
    species: string;
    latin?: string;
    tagline: string;
    bio: string;
    superpowers: { icon: string; text: string }[];
    loves: string[];
    hates: string[];
    quirks: string[];
    tools: { icon: string; text: string }[];
    boundaries: string[];
    characterSource: string;
    joined: string;
  };
  character: { species: string; palette: { body: string; accent: string; detail: string } };
  room: { id: string; label: string; origin: [number, number]; size: [number, number] };
  stations: { id: string; label: string; at: [number, number] }[];
  stages: { id: string; label: string; station: string }[];
}

export interface Readiness {
  id: string;
  label: string;
  ok: boolean;
  hint?: string;
}

export interface AgentSummary {
  manifest: AgentManifest;
  presence: Presence;
  readiness: Readiness[];
  stats: Record<string, number | string | null>;
  lastRunAt: string | null;
}

export interface GoogleStatus {
  clientConfigured: boolean;
  connected: boolean;
  email: string | null;
  connectedAt: string | null;
  redirectUri: string;
}

export interface SystemStatus {
  claude: { ok: boolean; version?: string; error?: string };
  google: GoogleStatus;
  port: number;
}

export interface Draft {
  id: string;
  runId: string;
  companyId: string | null;
  companyName: string;
  gmailDraftId: string | null;
  gmailMessageId: string | null;
  subject: string;
  to: string[];
  cc: string[];
  greeting: string;
  bodyText: string;
  bodyHtml: string;
  template: string | null;
  meta: {
    templateReason?: string;
    proofPoints?: string[];
    routingReason?: string;
    fit?: string;
    flags?: string[];
    warnings?: string[];
    wordCount?: number;
    category?: string;
    label?: string | null;
  };
  status: "drafted" | "sent" | "discarded" | "missing";
  createdAt: string;
  sentAt: string | null;
}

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

export interface OutreachOverview {
  profile: {
    owner: string;
    draftLabel: string;
    studyLabel: string;
    attachAs: string;
    models: { research: string; compose: string };
    rules: { bannedPhrases: string[]; minWords: number; maxWords: number; maxCc: number };
    signature: { signoff: string; lines: string[]; links: { label: string; url: string }[] };
  };
  study: { at: string; emails: number; observations: string[]; attachments: string[] } | null;
  styleGuide: string;
  stats: Record<string, number>;
  readiness: Readiness[];
  categories: Record<string, string>;
}

export interface CorpusItem {
  id: string;
  date: string;
  subject: string;
  to: string[];
  cc: string[];
  company: string | null;
  category: string | null;
  templateFamily: string | null;
  words: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : {};
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body as T;
}

const post = <T,>(path: string, body?: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) });

export const api = {
  system: () => request<SystemStatus>("/api/system"),
  agents: () => request<{ agents: AgentSummary[] }>("/api/agents"),
  runs: (agent?: string) => request<{ runs: Run[] }>(`/api/runs${agent ? `?agent=${agent}` : ""}`),
  run: (id: string) => request<{ run: Run; events: CabinetEvent[] }>(`/api/runs/${id}`),
  cancelRun: (id: string) => post<{ ok: boolean }>(`/api/runs/${id}/cancel`),
  recentEvents: () => request<{ events: CabinetEvent[] }>("/api/events/recent"),

  googleStatus: () => request<GoogleStatus>("/api/google/status"),
  googleClient: (json: string) => post<GoogleStatus>("/api/google/client", { json }),
  googleAuthUrl: () => request<{ url: string }>("/api/google/auth-url"),
  googleDisconnect: () => post<GoogleStatus>("/api/google/disconnect"),

  balthazar: {
    overview: () => request<OutreachOverview>("/api/agents/balthazar/overview"),
    briefs: (briefs: { company: string; website: string; contactsRaw: string; notes: string }[]) => post<{ runs: Run[] }>("/api/agents/balthazar/briefs", { briefs }),
    retry: (runId: string, force = false) => post<{ runs: Run[] }>(`/api/agents/balthazar/runs/${runId}/retry`, { force }),
    study: () => post<{ run: Run }>("/api/agents/balthazar/study"),
    drafts: () => request<{ drafts: Draft[] }>("/api/agents/balthazar/drafts"),
    send: (id: string) => post<{ ok: boolean; draft: Draft }>(`/api/agents/balthazar/drafts/${id}/send`, { confirm: true }),
    discard: (id: string) => post<{ ok: boolean }>(`/api/agents/balthazar/drafts/${id}/discard`),
    sync: () => post<{ checked: number; sent: number; missing: number }>("/api/agents/balthazar/sync"),
    ledger: () => request<{ companies: Company[] }>("/api/agents/balthazar/ledger"),
    setStatus: (id: string, status: string) => request<{ ok: boolean }>(`/api/agents/balthazar/ledger/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
    addCompany: (c: { name: string; domain?: string; status?: string }) => post<{ company: Company }>("/api/agents/balthazar/ledger", c),
    corpus: () => request<{ emails: CorpusItem[] }>("/api/agents/balthazar/corpus"),
    parseContacts: (raw: string) => post<{ contacts: { email: string; context: string }[] }>("/api/agents/balthazar/parse-contacts", { raw }),
    removeCompany: (id: string) => request<{ ok: boolean }>(`/api/agents/balthazar/ledger/${id}`, { method: "DELETE" }),
  },
};

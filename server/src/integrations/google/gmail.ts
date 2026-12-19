import { accessToken } from "./oauth.js";

/** Minimal Gmail REST client (users/me). Read, draft, label; sending happens only on explicit request. */

const BASE = "https://gmail.googleapis.com/gmail/v1/users/me";

async function gmail<T>(pathname: string, init: RequestInit & { query?: Record<string, string | string[] | undefined> } = {}): Promise<T> {
  const url = new URL(BASE + pathname);
  for (const [k, v] of Object.entries(init.query ?? {})) {
    if (v === undefined) continue;
    if (Array.isArray(v)) v.forEach((x) => url.searchParams.append(k, x));
    else url.searchParams.set(k, v);
  }
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
    if (res.status === 429 || res.status >= 500) {
      if (attempt < 4) {
        await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
        continue;
      }
    }
    if (!res.ok) {
      const text = await res.text();
      let msg = text;
      try {
        msg = JSON.parse(text).error?.message ?? text;
      } catch {
        /* keep raw */
      }
      throw new Error(`Gmail ${res.status}: ${msg.slice(0, 300)}`);
    }
    return (await res.json()) as T;
  }
}

export interface GmailLabel {
  id: string;
  name: string;
  type: "system" | "user";
  messagesTotal?: number;
}

export async function listLabels(): Promise<GmailLabel[]> {
  const r = await gmail<{ labels: GmailLabel[] }>("/labels");
  return r.labels ?? [];
}

export async function findLabel(name: string): Promise<GmailLabel | null> {
  const labels = await listLabels();
  const want = name.trim().toLowerCase();
  return labels.find((l) => l.name.toLowerCase() === want) ?? labels.find((l) => l.name.toLowerCase().endsWith("/" + want)) ?? null;
}

export async function listMessageIds(q: string, max = 500): Promise<string[]> {
  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const r = await gmail<{ messages?: { id: string }[]; nextPageToken?: string }>("/messages", {
      query: { q, maxResults: "100", pageToken },
    });
    for (const m of r.messages ?? []) ids.push(m.id);
    pageToken = r.nextPageToken;
  } while (pageToken && ids.length < max);
  return ids.slice(0, max);
}

interface Part {
  mimeType: string;
  filename?: string;
  headers?: { name: string; value: string }[];
  body?: { data?: string; size?: number; attachmentId?: string };
  parts?: Part[];
}

export interface RawMessage {
  id: string;
  threadId: string;
  labelIds: string[];
  internalDate: string;
  snippet: string;
  payload: Part;
}

export interface ParsedMessage {
  id: string;
  threadId: string;
  labelIds: string[];
  date: string;
  from: string;
  to: string[];
  cc: string[];
  subject: string;
  text: string;
  html: string;
  attachments: { filename: string; mimeType: string; size: number }[];
}

const decode = (data?: string) => (data ? Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8") : "");

function splitAddresses(v: string | undefined): string[] {
  if (!v) return [];
  return v
    .split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h\d)>/gi, "\n")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Remove quoted replies so the corpus holds only what the owner wrote. */
function stripQuoted(text: string): string {
  const cut = text.search(/\n(On .{5,120} wrote:|-{2,} ?Forwarded message|From: .+\nSent: )/);
  return (cut > 0 ? text.slice(0, cut) : text).trim();
}

export function parseMessage(m: RawMessage): ParsedMessage {
  const headers = new Map((m.payload.headers ?? []).map((h) => [h.name.toLowerCase(), h.value]));
  let text = "";
  let html = "";
  const attachments: ParsedMessage["attachments"] = [];
  const walk = (p: Part) => {
    if (p.filename) attachments.push({ filename: p.filename, mimeType: p.mimeType, size: p.body?.size ?? 0 });
    else if (p.mimeType === "text/plain" && !text) text = decode(p.body?.data);
    else if (p.mimeType === "text/html" && !html) html = decode(p.body?.data);
    p.parts?.forEach(walk);
  };
  walk(m.payload);
  if (!text && html) text = htmlToText(html);
  return {
    id: m.id,
    threadId: m.threadId,
    labelIds: m.labelIds ?? [],
    date: new Date(Number(m.internalDate)).toISOString(),
    from: headers.get("from") ?? "",
    to: splitAddresses(headers.get("to")),
    cc: splitAddresses(headers.get("cc")),
    subject: headers.get("subject") ?? "",
    text: stripQuoted(text),
    html,
    attachments,
  };
}

export async function getMessage(id: string): Promise<ParsedMessage> {
  return parseMessage(await gmail<RawMessage>(`/messages/${id}`, { query: { format: "full" } }));
}

export async function getMessageMeta(id: string) {
  const m = await gmail<RawMessage>(`/messages/${id}`, { query: { format: "metadata", metadataHeaders: ["To", "Cc", "Subject", "Date"] } });
  return parseMessage(m);
}

export async function createDraft(rawBase64Url: string): Promise<{ draftId: string; messageId: string; threadId: string }> {
  const r = await gmail<{ id: string; message: { id: string; threadId: string } }>("/drafts", {
    method: "POST",
    body: JSON.stringify({ message: { raw: rawBase64Url } }),
  });
  return { draftId: r.id, messageId: r.message.id, threadId: r.message.threadId };
}

export async function addLabels(messageId: string, labelIds: string[]) {
  if (!labelIds.length) return;
  await gmail(`/messages/${messageId}/modify`, { method: "POST", body: JSON.stringify({ addLabelIds: labelIds }) });
}

export async function getDraft(draftId: string): Promise<{ id: string; message: { id: string } } | null> {
  try {
    return await gmail(`/drafts/${draftId}`, { query: { format: "minimal" } });
  } catch (e) {
    if (String(e).includes("404")) return null;
    throw e;
  }
}

export async function deleteDraft(draftId: string) {
  const res = await fetch(`${BASE}/drafts/${draftId}`, { method: "DELETE", headers: { Authorization: `Bearer ${await accessToken()}` } });
  if (!res.ok && res.status !== 404) throw new Error(`Gmail ${res.status} deleting draft`);
}

/** Sends an existing draft. Only ever called from an explicit owner action in the UI. */
export async function sendDraft(draftId: string): Promise<{ id: string; threadId: string }> {
  return gmail("/drafts/send", { method: "POST", body: JSON.stringify({ id: draftId }) });
}

import { randomBytes } from "node:crypto";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { PORT, SECRETS_DIR, readJson, writeJson } from "../../config.js";

/**
 * Google OAuth for a single owner, stored locally in data/secrets (git-ignored).
 *
 * The owner creates their own OAuth client in Google Cloud (Desktop app type),
 * pastes the client JSON into the Cabinet once, then clicks Connect. Google's
 * own consent screen is the permission dialog. Nothing leaves this machine
 * except calls to Google.
 */

const CLIENT_FILE = path.join(SECRETS_DIR, "google-client.json");
const TOKEN_FILE = path.join(SECRETS_DIR, "google-token.json");

/** gmail.modify = read, compose drafts, labels, send. It cannot permanently delete mail. */
export const GMAIL_SCOPES = ["https://www.googleapis.com/auth/gmail.modify", "openid", "email"];

export const REDIRECT_URI = `http://127.0.0.1:${PORT}/oauth/google/callback`;

interface ClientConfig {
  clientId: string;
  clientSecret: string;
}

interface TokenSet {
  access_token: string;
  refresh_token?: string;
  expires_at: number;
  scope: string;
  email?: string;
  connected_at: string;
}

const pendingStates = new Map<string, number>();

export function getClient(): ClientConfig | null {
  const c = readJson<ClientConfig | null>(CLIENT_FILE, null);
  return c && c.clientId && c.clientSecret ? c : null;
}

/** Accepts either the JSON file Google lets you download, or a plain {clientId, clientSecret}. */
export function saveClient(raw: unknown): ClientConfig {
  let obj = raw as Record<string, any>;
  if (typeof raw === "string") obj = JSON.parse(raw);
  const inner = obj.installed ?? obj.web ?? obj;
  const clientId = String(inner.client_id ?? inner.clientId ?? "").trim();
  const clientSecret = String(inner.client_secret ?? inner.clientSecret ?? "").trim();
  if (!clientId.endsWith(".apps.googleusercontent.com")) throw new Error("That does not look like a Google OAuth client ID (it should end in .apps.googleusercontent.com).");
  if (!clientSecret) throw new Error("The client secret is missing.");
  const cfg = { clientId, clientSecret };
  writeJson(CLIENT_FILE, cfg);
  return cfg;
}

export function getToken(): TokenSet | null {
  return readJson<TokenSet | null>(TOKEN_FILE, null);
}

export function authUrl(): string {
  const client = getClient();
  if (!client) throw new Error("Add your Google OAuth client first.");
  const state = randomBytes(16).toString("hex");
  pendingStates.set(state, Date.now());
  const params = new URLSearchParams({
    client_id: client.clientId,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: GMAIL_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export async function handleCallback(code: string, state: string): Promise<TokenSet> {
  const issued = pendingStates.get(state);
  pendingStates.delete(state);
  if (!issued || Date.now() - issued > 15 * 60_000) throw new Error("This sign-in link expired. Start the connection again from the Cabinet.");
  const client = getClient();
  if (!client) throw new Error("Google client is not configured.");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: client.clientId,
      client_secret: client.clientSecret,
      redirect_uri: REDIRECT_URI,
      grant_type: "authorization_code",
    }),
  });
  const body = (await res.json()) as Record<string, any>;
  if (!res.ok) throw new Error(`Google refused the sign-in: ${body.error_description ?? body.error ?? res.status}`);
  const token: TokenSet = {
    access_token: body.access_token,
    refresh_token: body.refresh_token,
    expires_at: Date.now() + Number(body.expires_in ?? 3600) * 1000,
    scope: body.scope,
    connected_at: new Date().toISOString(),
  };
  if (!token.scope?.includes("gmail.modify")) {
    throw new Error("Gmail permission was not granted. Tick the Gmail checkbox on Google's consent screen and try again.");
  }
  writeJson(TOKEN_FILE, token);
  const profile = await gmailProfileEmail(token.access_token).catch(() => undefined);
  token.email = profile;
  writeJson(TOKEN_FILE, token);
  return token;
}

async function gmailProfileEmail(accessToken: string): Promise<string | undefined> {
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) return undefined;
  const j = (await res.json()) as { emailAddress?: string };
  return j.emailAddress;
}

let refreshing: Promise<string> | null = null;

export async function accessToken(): Promise<string> {
  const token = getToken();
  if (!token) throw new Error("Gmail is not connected. Open the Cabinet and connect Gmail.");
  if (token.expires_at - Date.now() > 60_000) return token.access_token;
  if (!token.refresh_token) throw new Error("Gmail access expired and there is no refresh token. Reconnect Gmail.");
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const client = getClient();
    if (!client) throw new Error("Google client is not configured.");
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: client.clientId,
        client_secret: client.clientSecret,
        refresh_token: token.refresh_token!,
        grant_type: "refresh_token",
      }),
    });
    const body = (await res.json()) as Record<string, any>;
    if (!res.ok) {
      if (body.error === "invalid_grant") {
        throw new Error(
          "Google revoked the saved Gmail access (this happens every 7 days while the Google app is in Testing mode). Reconnect Gmail, and publish the OAuth app to stop it recurring.",
        );
      }
      throw new Error(`Could not refresh Gmail access: ${body.error_description ?? body.error}`);
    }
    const next: TokenSet = { ...token, access_token: body.access_token, expires_at: Date.now() + Number(body.expires_in ?? 3600) * 1000 };
    writeJson(TOKEN_FILE, next);
    return next.access_token;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function disconnect() {
  const token = getToken();
  if (token?.refresh_token || token?.access_token) {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token.refresh_token ?? token.access_token)}`, { method: "POST" }).catch(() => {});
  }
  if (existsSync(TOKEN_FILE)) rmSync(TOKEN_FILE);
}

export function googleStatus() {
  const client = getClient();
  const token = getToken();
  return {
    clientConfigured: !!client,
    connected: !!token,
    email: token?.email ?? null,
    connectedAt: token?.connected_at ?? null,
    redirectUri: REDIRECT_URI,
  };
}

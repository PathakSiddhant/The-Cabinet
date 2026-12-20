import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/** Repository root (server/src -> ../..). */
export const ROOT = path.resolve(here, "..", "..");

/**
 * Everything private lives under DATA_DIR and is git-ignored:
 * playbooks, templates, resumes, learned style, Gmail tokens and the database.
 */
export const DATA_DIR = path.resolve(process.env.CABINET_DATA_DIR ?? path.join(ROOT, "data"));
export const SECRETS_DIR = path.join(DATA_DIR, "secrets");
export const RUNTIME_DIR = path.join(DATA_DIR, "runtime");
export const AGENTS_DATA_DIR = path.join(DATA_DIR, "agents");
export const WEB_DIST = path.join(ROOT, "web", "dist");

/**
 * "main" is the always-on Cabinet (npm start / npm run serve) on 4747. "dev" is a development
 * server (npm run dev) on 4749: it can run next to the main one on the same data, and leaves
 * the housekeeping (recovering interrupted runs, syncing drafts with Gmail) to the main one.
 */
export const ROLE: "main" | "dev" = (process.env.CABINET_ROLE ?? (process.env.npm_lifecycle_event === "dev" ? "dev" : "main")) === "dev" ? "dev" : "main";
export const PORT = Number(process.env.CABINET_PORT ?? (ROLE === "dev" ? 4749 : 4747));
export const HOST = process.env.CABINET_HOST ?? "127.0.0.1";

/** The timezone every timestamp is shown in. Storage stays UTC (ISO strings). */
export const DISPLAY_TZ = process.env.CABINET_TZ ?? "Asia/Kolkata";

for (const dir of [DATA_DIR, SECRETS_DIR, RUNTIME_DIR, AGENTS_DATA_DIR]) {
  mkdirSync(dir, { recursive: true });
}

export function agentDataDir(agentId: string): string {
  const dir = path.join(AGENTS_DATA_DIR, agentId);
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** Locate the Claude Code CLI. The app drives it headless so work runs on the owner's Claude plan. */
export function claudeBinary(): string {
  if (process.env.CLAUDE_BIN) return process.env.CLAUDE_BIN;
  const candidates =
    process.platform === "win32"
      ? [path.join(homedir(), ".local", "bin", "claude.exe")]
      : [path.join(homedir(), ".local", "bin", "claude"), "/usr/local/bin/claude", "/opt/homebrew/bin/claude"];
  for (const c of candidates) if (existsSync(c)) return c;
  return "claude";
}

export function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(file: string, value: unknown): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value, null, 2), "utf8");
}

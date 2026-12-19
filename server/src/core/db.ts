import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { DATA_DIR } from "../config.js";

/**
 * One local SQLite file (node:sqlite, no native build step).
 * Core tables are shared by every agent; agents create their own tables via `migrate`.
 */
export const db = new DatabaseSync(path.join(DATA_DIR, "cabinet.db"));
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

db.exec(`
CREATE TABLE IF NOT EXISTS runs (
  id          TEXT PRIMARY KEY,
  agent_id    TEXT NOT NULL,
  kind        TEXT NOT NULL,
  title       TEXT NOT NULL,
  status      TEXT NOT NULL,           -- queued | running | waiting | done | failed | cancelled | skipped
  stage       TEXT,
  batch_id    TEXT,
  input_json  TEXT NOT NULL DEFAULT '{}',
  output_json TEXT,
  error       TEXT,
  created_at  TEXT NOT NULL,
  started_at  TEXT,
  finished_at TEXT
);
CREATE INDEX IF NOT EXISTS runs_agent_created ON runs(agent_id, created_at DESC);

CREATE TABLE IF NOT EXISTS events (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id    TEXT,
  agent_id  TEXT NOT NULL,
  ts        TEXT NOT NULL,
  stage     TEXT,
  type      TEXT NOT NULL,             -- stage | log | tool | thought | warn | error | result
  message   TEXT NOT NULL,
  data_json TEXT
);
CREATE INDEX IF NOT EXISTS events_run ON events(run_id, id);
CREATE INDEX IF NOT EXISTS events_agent ON events(agent_id, id DESC);

CREATE TABLE IF NOT EXISTS kv (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`);

export function kvGet<T>(key: string, fallback: T): T {
  const row = db.prepare("SELECT value FROM kv WHERE key = ?").get(key) as { value: string } | undefined;
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export function kvSet(key: string, value: unknown) {
  db.prepare("INSERT INTO kv(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(
    key,
    JSON.stringify(value),
  );
}

export function parseJson<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

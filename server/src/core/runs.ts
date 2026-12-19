import { randomUUID } from "node:crypto";
import { bus, type CabinetEvent } from "./bus.js";
import { db, parseJson } from "./db.js";
import { nowIso } from "./time.js";

export type RunStatus = "queued" | "running" | "waiting" | "done" | "failed" | "cancelled" | "skipped";

export interface Run {
  id: string;
  agentId: string;
  kind: string;
  title: string;
  status: RunStatus;
  stage: string | null;
  batchId: string | null;
  input: unknown;
  output: unknown;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

/** Where an agent is standing on the office floor and what it is doing. Drives the 3D scene. */
export interface Presence {
  agentId: string;
  mood: "idle" | "working" | "waiting" | "error";
  station: string;
  activity: string;
  runId: string | null;
  since: string;
}

type RunRow = {
  id: string;
  agent_id: string;
  kind: string;
  title: string;
  status: RunStatus;
  stage: string | null;
  batch_id: string | null;
  input_json: string;
  output_json: string | null;
  error: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
};

export function rowToRun(r: RunRow): Run {
  return {
    id: r.id,
    agentId: r.agent_id,
    kind: r.kind,
    title: r.title,
    status: r.status,
    stage: r.stage,
    batchId: r.batch_id,
    input: parseJson(r.input_json, {}),
    output: parseJson(r.output_json, null),
    error: r.error,
    createdAt: r.created_at,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
  };
}

export function getRun(id: string): Run | null {
  const row = db.prepare("SELECT * FROM runs WHERE id = ?").get(id) as RunRow | undefined;
  return row ? rowToRun(row) : null;
}

export function listRuns(opts: { agentId?: string; limit?: number; kind?: string } = {}): Run[] {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (opts.agentId) {
    where.push("agent_id = ?");
    args.push(opts.agentId);
  }
  if (opts.kind) {
    where.push("kind = ?");
    args.push(opts.kind);
  }
  const sql = `SELECT * FROM runs ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC LIMIT ?`;
  args.push(opts.limit ?? 100);
  return (db.prepare(sql).all(...args) as RunRow[]).map(rowToRun);
}

export function listEvents(runId: string): CabinetEvent[] {
  type Row = { id: number; run_id: string | null; agent_id: string; ts: string; stage: string | null; type: CabinetEvent["type"]; message: string; data_json: string | null };
  return (db.prepare("SELECT * FROM events WHERE run_id = ? ORDER BY id").all(runId) as Row[]).map((r) => ({
    id: r.id,
    runId: r.run_id,
    agentId: r.agent_id,
    ts: r.ts,
    stage: r.stage,
    type: r.type,
    message: r.message,
    data: parseJson(r.data_json, undefined),
  }));
}

export function recentEvents(limit = 80): CabinetEvent[] {
  type Row = { id: number; run_id: string | null; agent_id: string; ts: string; stage: string | null; type: CabinetEvent["type"]; message: string };
  return (db.prepare("SELECT id, run_id, agent_id, ts, stage, type, message FROM events ORDER BY id DESC LIMIT ?").all(limit) as Row[])
    .reverse()
    .map((r) => ({ id: r.id, runId: r.run_id, agentId: r.agent_id, ts: r.ts, stage: r.stage, type: r.type, message: r.message }));
}

function publishRun(id: string) {
  const run = getRun(id);
  if (run) bus.publish({ kind: "run", run });
}

export function updateRun(id: string, patch: Partial<Pick<Run, "status" | "stage" | "output" | "error" | "title">>) {
  const sets: string[] = [];
  const args: (string | null)[] = [];
  if (patch.status !== undefined) {
    sets.push("status = ?");
    args.push(patch.status);
    if (patch.status === "running") {
      sets.push("started_at = COALESCE(started_at, ?)");
      args.push(nowIso());
    }
    if (["done", "failed", "cancelled", "skipped", "waiting"].includes(patch.status)) {
      sets.push("finished_at = ?");
      args.push(nowIso());
    }
  }
  if (patch.stage !== undefined) {
    sets.push("stage = ?");
    args.push(patch.stage);
  }
  if (patch.output !== undefined) {
    sets.push("output_json = ?");
    args.push(JSON.stringify(patch.output));
  }
  if (patch.error !== undefined) {
    sets.push("error = ?");
    args.push(patch.error);
  }
  if (patch.title !== undefined) {
    sets.push("title = ?");
    args.push(patch.title);
  }
  if (!sets.length) return;
  args.push(id);
  db.prepare(`UPDATE runs SET ${sets.join(", ")} WHERE id = ?`).run(...args);
  publishRun(id);
}

export function logEvent(e: Omit<CabinetEvent, "id" | "ts"> & { ts?: string }): CabinetEvent {
  const ts = e.ts ?? nowIso();
  const res = db
    .prepare("INSERT INTO events(run_id, agent_id, ts, stage, type, message, data_json) VALUES(?, ?, ?, ?, ?, ?, ?)")
    .run(e.runId, e.agentId, ts, e.stage, e.type, e.message, e.data === undefined ? null : JSON.stringify(e.data));
  const event: CabinetEvent = { ...e, id: Number(res.lastInsertRowid), ts };
  bus.publish({ kind: "event", event });
  return event;
}

// ---------------------------------------------------------------- presence

const presence = new Map<string, Presence>();

export function setPresence(agentId: string, p: Omit<Presence, "agentId" | "since">) {
  const prev = presence.get(agentId);
  const next: Presence = {
    agentId,
    ...p,
    since: prev && prev.station === p.station && prev.mood === p.mood ? prev.since : nowIso(),
  };
  presence.set(agentId, next);
  bus.publish({ kind: "agent", agent: next });
}

export function getPresence(agentId: string): Presence {
  return presence.get(agentId) ?? { agentId, mood: "idle", station: "lounge", activity: "Off duty", runId: null, since: nowIso() };
}

// ---------------------------------------------------------------- execution

export interface RunContext {
  run: Run;
  signal: AbortSignal;
  log: (type: CabinetEvent["type"], message: string, data?: unknown) => CabinetEvent;
  stage: (stage: string, message: string, station: string) => void;
  presence: (station: string, activity: string, mood?: Presence["mood"]) => void;
}

export type RunHandler = (ctx: RunContext) => Promise<{ status?: RunStatus; output?: unknown } | void>;

interface QueueItem {
  runId: string;
  handler: RunHandler;
}

const queues = new Map<string, { items: QueueItem[]; active: number; limit: number }>();
const controllers = new Map<string, AbortController>();

export function setConcurrency(agentId: string, limit: number) {
  const q = queues.get(agentId) ?? { items: [], active: 0, limit };
  q.limit = Math.max(1, limit);
  queues.set(agentId, q);
}

export function createRun(opts: { agentId: string; kind: string; title: string; input: unknown; batchId?: string | null }): Run {
  const id = randomUUID();
  db.prepare(
    "INSERT INTO runs(id, agent_id, kind, title, status, batch_id, input_json, created_at) VALUES(?, ?, ?, ?, 'queued', ?, ?, ?)",
  ).run(id, opts.agentId, opts.kind, opts.title, opts.batchId ?? null, JSON.stringify(opts.input ?? {}), nowIso());
  publishRun(id);
  return getRun(id)!;
}

export function enqueue(run: Run, handler: RunHandler) {
  const q = queues.get(run.agentId) ?? { items: [], active: 0, limit: 1 };
  queues.set(run.agentId, q);
  q.items.push({ runId: run.id, handler });
  pump(run.agentId);
}

export function cancelRun(id: string): boolean {
  const ctrl = controllers.get(id);
  if (ctrl) {
    ctrl.abort();
    return true;
  }
  const run = getRun(id);
  if (run && run.status === "queued") {
    for (const q of queues.values()) q.items = q.items.filter((i) => i.runId !== id);
    updateRun(id, { status: "cancelled", error: "Cancelled before it started" });
    return true;
  }
  return false;
}

function pump(agentId: string) {
  const q = queues.get(agentId);
  if (!q) return;
  while (q.active < q.limit && q.items.length) {
    const item = q.items.shift()!;
    q.active++;
    execute(item)
      .catch(() => {})
      .finally(() => {
        q.active--;
        if (q.active === 0 && q.items.length === 0) {
          setPresence(agentId, { mood: "idle", station: "lounge", activity: "Waiting for the next brief", runId: null });
        }
        pump(agentId);
      });
  }
}

async function execute({ runId, handler }: QueueItem) {
  const run = getRun(runId);
  if (!run || run.status === "cancelled") return;
  const ctrl = new AbortController();
  controllers.set(runId, ctrl);
  let currentStage: string | null = null;

  const ctx: RunContext = {
    run,
    signal: ctrl.signal,
    log: (type, message, data) => logEvent({ runId, agentId: run.agentId, stage: currentStage, type, message, data }),
    stage: (stage, message, station) => {
      currentStage = stage;
      updateRun(runId, { stage });
      logEvent({ runId, agentId: run.agentId, stage, type: "stage", message });
      setPresence(run.agentId, { mood: "working", station, activity: message, runId });
    },
    presence: (station, activity, mood = "working") => setPresence(run.agentId, { mood, station, activity, runId }),
  };

  updateRun(runId, { status: "running" });
  try {
    const res = (await handler(ctx)) ?? {};
    if (ctrl.signal.aborted) throw new Error("Cancelled");
    updateRun(runId, { status: res.status ?? "done", output: res.output ?? null, stage: currentStage });
  } catch (err) {
    const cancelled = ctrl.signal.aborted;
    const message = err instanceof Error ? err.message : String(err);
    logEvent({ runId, agentId: run.agentId, stage: currentStage, type: "error", message: cancelled ? "Run cancelled" : message });
    updateRun(runId, { status: cancelled ? "cancelled" : "failed", error: cancelled ? "Cancelled" : message });
  } finally {
    controllers.delete(runId);
  }
}

/** Runs that were mid-flight when the server stopped cannot resume; mark them so the UI is honest. */
export function recoverInterruptedRuns() {
  const stale = db.prepare("SELECT id FROM runs WHERE status IN ('running', 'queued')").all() as { id: string }[];
  for (const { id } of stale) {
    updateRun(id, { status: "failed", error: "Interrupted: the Cabinet restarted while this was in progress. Retry it from the run view." });
  }
}

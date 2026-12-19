import { useSyncExternalStore } from "react";
import { api, type AgentSummary, type CabinetEvent, type Presence, type Run, type SystemStatus } from "./api";

/**
 * One live picture of the office, fed by Server-Sent Events.
 * The roster, dossier, teleprinter and the 3D floor all read from here.
 */

interface LiveState {
  online: boolean;
  system: SystemStatus | null;
  agents: Record<string, AgentSummary>;
  presence: Record<string, Presence>;
  runs: Record<string, Run>;
  events: CabinetEvent[];
  /** Increments whenever something changed that panels might want to refetch for (drafts, ledger). */
  revision: number;
}

let state: LiveState = { online: false, system: null, agents: {}, presence: {}, runs: {}, events: [], revision: 0 };
const listeners = new Set<() => void>();
const eventListeners = new Set<(e: CabinetEvent) => void>();

function set(patch: Partial<LiveState> | ((s: LiveState) => Partial<LiveState>)) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  listeners.forEach((l) => l());
}

export function useLive<T>(selector: (s: LiveState) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => selector(state),
  );
}

export function onLiveEvent(fn: (e: CabinetEvent) => void) {
  eventListeners.add(fn);
  return () => {
    eventListeners.delete(fn);
  };
}

export async function refreshAgents() {
  const { agents } = await api.agents();
  set((s) => ({
    agents: Object.fromEntries(agents.map((a) => [a.manifest.id, a])),
    presence: { ...Object.fromEntries(agents.map((a) => [a.manifest.id, a.presence])), ...s.presence },
  }));
}

export async function refreshSystem() {
  set({ system: await api.system() });
}

export async function refreshRuns() {
  const { runs } = await api.runs();
  set({ runs: Object.fromEntries(runs.map((r) => [r.id, r])) });
}

let started = false;

export function startLive() {
  if (started) return;
  started = true;
  Promise.all([refreshAgents(), refreshSystem(), refreshRuns(), api.recentEvents().then(({ events }) => set({ events }))]).catch(() => {});

  const connect = () => {
    const es = new EventSource("/api/stream");
    es.onopen = () => {
      set({ online: true });
      // Catch up on anything missed while disconnected.
      refreshRuns().catch(() => {});
      refreshAgents().catch(() => {});
    };
    es.onerror = () => set({ online: false });
    es.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.kind === "event") {
        const e = msg.event as CabinetEvent;
        set((s) => ({ events: [...s.events.slice(-199), e], revision: e.type === "result" ? s.revision + 1 : s.revision }));
        eventListeners.forEach((fn) => fn(e));
      } else if (msg.kind === "run") {
        const r = msg.run as Run;
        set((s) => ({ runs: { ...s.runs, [r.id]: r }, revision: ["done", "failed", "waiting"].includes(r.status) ? s.revision + 1 : s.revision }));
        if (["done", "failed", "waiting", "cancelled"].includes(r.status)) refreshAgents().catch(() => {});
      } else if (msg.kind === "agent") {
        const p = msg.agent as Presence;
        set((s) => ({ presence: { ...s.presence, [p.agentId]: p } }));
      }
    };
  };
  connect();
  setInterval(() => refreshSystem().catch(() => {}), 60_000);
}

export function bumpRevision() {
  set((s) => ({ revision: s.revision + 1 }));
}

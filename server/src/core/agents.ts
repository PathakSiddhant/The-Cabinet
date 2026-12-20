import type { Router } from "express";
import { getPresence, listRuns, type Presence } from "./runs.js";

/**
 * Every agent in the Cabinet is a "minister" holding one portfolio.
 * An agent module declares who it is (manifest), how it looks on the office
 * floor (character), where it works (stations), and exposes its own routes.
 */

export interface Character {
  /** Which figure the office floor builds. Each species is a procedural low-poly figure. */
  species: "myna" | "owl" | "heron" | "otter" | "fox" | "tortoise";
  palette: { body: string; accent: string; detail: string };
}

export interface Station {
  id: string;
  label: string;
  /** Grid position on the office floor (x, z) in metres. */
  at: [number, number];
}

/** A line with an icon. Icon keys come from the web app's icon registry (web/src/components/icons.tsx). */
export interface PersonaItem {
  icon: string;
  text: string;
}

export interface Persona {
  /** Cabinet seat number, in the order ministers joined. */
  seat: number;
  /** What the character is, in plain words, and its Latin name if it has one. */
  species: string;
  latin?: string;
  /** Short line under the name on the profile card. */
  tagline: string;
  /** A paragraph in the minister's own voice, shown as a speech bubble. */
  bio: string;
  superpowers: PersonaItem[];
  loves: string[];
  hates: string[];
  quirks: string[];
  /** The tools and systems this minister works with. */
  tools: PersonaItem[];
  /** What they will never do, stated plainly. */
  boundaries: string[];
  /** Where the 3D character comes from. Every minister uses a different source. */
  characterSource: string;
  /** ISO date the minister joined the Cabinet. */
  joined: string;
}

export interface AgentManifest {
  id: string;
  name: string;
  portfolio: string;
  /** One line, in plain words, of what this minister does. */
  brief: string;
  persona: Persona;
  character: Character;
  /** The agent's room on the floor plan. */
  room: { id: string; label: string; origin: [number, number]; size: [number, number] };
  stations: Station[];
  /** Ordered stages a typical run moves through, for the pipeline view. */
  stages: { id: string; label: string; station: string }[];
}

export interface AgentModule {
  manifest: AgentManifest;
  init(): void | Promise<void>;
  routes(router: Router): void;
  /** Readiness checklist shown in the agent's dossier (e.g. Gmail connected, playbook present). */
  readiness(): Promise<{ id: string; label: string; ok: boolean; hint?: string }[]>;
  stats(): Record<string, number | string | null>;
}

const registry = new Map<string, AgentModule>();

export function registerAgent(mod: AgentModule) {
  registry.set(mod.manifest.id, mod);
}

export function getAgent(id: string) {
  return registry.get(id) ?? null;
}

export function allAgents() {
  return [...registry.values()];
}

export async function agentSummary(mod: AgentModule): Promise<{
  manifest: AgentManifest;
  presence: Presence;
  readiness: Awaited<ReturnType<AgentModule["readiness"]>>;
  stats: Record<string, number | string | null>;
  lastRunAt: string | null;
}> {
  const last = listRuns({ agentId: mod.manifest.id, limit: 1 })[0];
  return {
    manifest: mod.manifest,
    presence: getPresence(mod.manifest.id),
    readiness: await mod.readiness(),
    stats: mod.stats(),
    lastRunAt: last?.createdAt ?? null,
  };
}

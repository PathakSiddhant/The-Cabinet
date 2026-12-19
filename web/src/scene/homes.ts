/**
 * Where the owner has put each minister. Drop a minister somewhere and that spot
 * becomes their hangout while idle. Remembered across reloads.
 */
const KEY = "cabinet.homes";

let homes: Record<string, [number, number]> = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
})();

export function getHome(agentId: string): [number, number] | null {
  return homes[agentId] ?? null;
}

export function setHome(agentId: string, at: [number, number] | null) {
  homes = { ...homes };
  if (at) homes[agentId] = at;
  else delete homes[agentId];
  localStorage.setItem(KEY, JSON.stringify(homes));
  window.dispatchEvent(new CustomEvent("cabinet:home", { detail: { agentId } }));
}

/** Subscribe to home changes for one minister (for example, "Back to his perch" in the profile). */
export function onHomeChange(agentId: string, fn: (at: [number, number] | null) => void) {
  const h = (e: Event) => (e as CustomEvent<{ agentId: string }>).detail.agentId === agentId && fn(getHome(agentId));
  window.addEventListener("cabinet:home", h);
  return () => window.removeEventListener("cabinet:home", h);
}

/** Shared flag so camera controls and other characters know a drag is in progress. */
export const dragState = { active: false };

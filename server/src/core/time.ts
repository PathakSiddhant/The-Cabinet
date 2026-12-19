import { DISPLAY_TZ } from "../config.js";

export const nowIso = () => new Date().toISOString();

/** Human readable timestamp in the display timezone (IST by default). */
export function formatLocal(iso: string | Date, opts: Intl.DateTimeFormatOptions = {}): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: DISPLAY_TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    ...opts,
  }).format(d);
}

export function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

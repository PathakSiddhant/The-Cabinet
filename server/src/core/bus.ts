import { EventEmitter } from "node:events";
import type { Response } from "express";

/**
 * In-process event bus. Everything the office floor shows live (agent moods,
 * run progress, tool calls) flows through here and out over Server-Sent Events.
 */
export type BusMessage =
  | { kind: "event"; event: CabinetEvent }
  | { kind: "run"; run: unknown }
  | { kind: "agent"; agent: unknown }
  | { kind: "system"; system: unknown };

export interface CabinetEvent {
  id: number;
  runId: string | null;
  agentId: string;
  ts: string;
  stage: string | null;
  type: "stage" | "log" | "tool" | "thought" | "warn" | "error" | "result";
  message: string;
  data?: unknown;
}

class Bus extends EventEmitter {
  publish(msg: BusMessage) {
    this.emit("message", msg);
  }
}

export const bus = new Bus();
bus.setMaxListeners(100);

export function attachSse(res: Response) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write("retry: 2000\n\n");
  const send = (msg: BusMessage) => res.write(`data: ${JSON.stringify(msg)}\n\n`);
  const ping = setInterval(() => res.write(": ping\n\n"), 20000);
  bus.on("message", send);
  res.on("close", () => {
    clearInterval(ping);
    bus.off("message", send);
  });
}

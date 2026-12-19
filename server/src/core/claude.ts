import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { RUNTIME_DIR, claudeBinary } from "../config.js";

/**
 * Drives the locally installed Claude Code CLI in headless (`-p`) mode.
 *
 * Why the CLI and not the API: the CLI runs on whatever the owner is signed in
 * with (a Claude Pro or Max plan), so agent work draws on the same plan limits
 * as chatting. The Claude API is billed separately per token.
 *
 * Each call gets a clean, sandboxed context:
 *  - a custom system prompt (no Claude Code persona),
 *  - an empty working directory (no project CLAUDE.md),
 *  - no user settings, hooks or MCP servers,
 *  - only the tools the caller names, pre-approved, everything else denied.
 */

export interface ClaudeToolEvent {
  kind: "tool_use" | "tool_result" | "text";
  name?: string;
  input?: unknown;
  summary: string;
}

export interface ClaudeCallOptions<T> {
  system: string;
  /** The full task, sent over stdin so large context (playbooks, corpora) has no length limit. */
  prompt: string;
  schema?: object;
  tools?: string[];
  model?: string;
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  signal?: AbortSignal;
  timeoutMs?: number;
  onEvent?: (e: ClaudeToolEvent) => void;
  /** Optional validator run on structured output. */
  validate?: (v: unknown) => v is T;
}

export interface ClaudeCallResult<T> {
  output: T;
  text: string;
  durationMs: number;
  turns: number;
  webSearches: number;
  webFetches: number;
  model: string | null;
}

export class ClaudeError extends Error {
  constructor(message: string, readonly detail?: string) {
    super(message);
  }
}

const SANDBOX = path.join(RUNTIME_DIR, "claude-sandbox");
mkdirSync(SANDBOX, { recursive: true });

function summarizeToolInput(name: string, input: Record<string, unknown> | undefined): string {
  if (!input) return name;
  if (name === "WebSearch" && typeof input.query === "string") return `Searching: ${input.query}`;
  if (name === "WebFetch" && typeof input.url === "string") return `Reading ${input.url}`;
  if (name === "StructuredOutput") return "Writing structured result";
  return `${name}`;
}

export async function callClaude<T = unknown>(opts: ClaudeCallOptions<T>): Promise<ClaudeCallResult<T>> {
  const tools = opts.tools ?? [];
  const args = [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--no-session-persistence",
    "--setting-sources",
    "",
    "--strict-mcp-config",
    "--mcp-config",
    '{"mcpServers":{}}',
    "--permission-mode",
    "dontAsk",
    "--system-prompt",
    opts.system,
    "--tools",
    tools.join(","),
  ];
  if (tools.length) args.push("--allowedTools", ...tools);
  if (opts.schema) args.push("--json-schema", JSON.stringify(opts.schema));
  if (opts.model) args.push("--model", opts.model);
  if (opts.effort) args.push("--effort", opts.effort);

  const started = Date.now();
  const child = spawn(claudeBinary(), args, {
    cwd: SANDBOX,
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
    env: { ...process.env, CLAUDE_CODE_ENTRYPOINT: "the-cabinet" },
  });

  let stdoutBuf = "";
  let stderr = "";
  let finalResult: Record<string, unknown> | null = null;
  let texts: string[] = [];
  let webSearches = 0;
  let webFetches = 0;
  let model: string | null = null;

  const handleLine = (line: string) => {
    if (!line.trim()) return;
    let msg: Record<string, any>;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    if (msg.type === "system" && msg.subtype === "init") model = msg.model ?? null;
    if (msg.type === "assistant") {
      for (const c of msg.message?.content ?? []) {
        if (c.type === "tool_use") {
          if (c.name === "WebSearch") webSearches++;
          if (c.name === "WebFetch") webFetches++;
          opts.onEvent?.({ kind: "tool_use", name: c.name, input: c.input, summary: summarizeToolInput(c.name, c.input) });
        } else if (c.type === "text" && c.text?.trim()) {
          texts.push(c.text);
          opts.onEvent?.({ kind: "text", summary: c.text.trim().slice(0, 400) });
        }
      }
    }
    if (msg.type === "user") {
      for (const c of msg.message?.content ?? []) {
        if (c?.type === "tool_result") {
          const content = typeof c.content === "string" ? c.content : JSON.stringify(c.content ?? "");
          if (!content.startsWith("Structured output provided")) {
            opts.onEvent?.({ kind: "tool_result", summary: content.replace(/\s+/g, " ").slice(0, 220) });
          }
        }
      }
    }
    if (msg.type === "result") finalResult = msg;
  };

  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    stdoutBuf += chunk;
    let idx: number;
    while ((idx = stdoutBuf.indexOf("\n")) >= 0) {
      handleLine(stdoutBuf.slice(0, idx));
      stdoutBuf = stdoutBuf.slice(idx + 1);
    }
  });
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (c: string) => (stderr += c));

  child.stdin.end(opts.prompt, "utf8");

  const timeoutMs = opts.timeoutMs ?? 8 * 60_000;
  const exitCode: number = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill();
      reject(new ClaudeError(`Claude did not finish within ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
    const onAbort = () => {
      child.kill();
      clearTimeout(timer);
      reject(new ClaudeError("Cancelled"));
    };
    opts.signal?.addEventListener("abort", onAbort, { once: true });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(new ClaudeError(`Could not start the Claude CLI (${claudeBinary()}): ${err.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", onAbort);
      if (stdoutBuf) handleLine(stdoutBuf);
      resolve(code ?? 0);
    });
  });

  const result = finalResult as Record<string, any> | null;
  if (!result) {
    throw new ClaudeError(
      `Claude CLI exited (code ${exitCode}) without a result`,
      stderr.slice(-2000) || "No output. Is the CLI installed and signed in? Run `claude` once in a terminal.",
    );
  }
  if (result.is_error || result.subtype !== "success") {
    const reason = String(result.result ?? result.subtype ?? "unknown error");
    throw new ClaudeError(`Claude run failed: ${reason.slice(0, 500)}`, stderr.slice(-2000));
  }

  let output: unknown = result.structured_output;
  if (opts.schema && output === undefined) {
    // Fall back to parsing the final text if the CLI did not surface structured output.
    const raw = String(result.result ?? "");
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        output = JSON.parse(match[0]);
      } catch {
        /* handled below */
      }
    }
    if (output === undefined) throw new ClaudeError("Claude returned no structured output", raw.slice(0, 1000));
  }
  if (!opts.schema) output = result.result;
  if (opts.validate && !opts.validate(output)) throw new ClaudeError("Claude output failed validation", JSON.stringify(output).slice(0, 1000));

  return {
    output: output as T,
    text: texts.join("\n"),
    durationMs: Date.now() - started,
    turns: Number(result.num_turns ?? 0),
    webSearches,
    webFetches,
    model,
  };
}

/** Quick health probe used by the status bar: is the CLI present and signed in? */
export async function probeClaude(): Promise<{ ok: boolean; version?: string; error?: string }> {
  return new Promise((resolve) => {
    const child = spawn(claudeBinary(), ["--version"], { windowsHide: true });
    let out = "";
    child.stdout.on("data", (c) => (out += c));
    child.on("error", (e) => resolve({ ok: false, error: e.message }));
    child.on("close", (code) => resolve(code === 0 ? { ok: true, version: out.trim() } : { ok: false, error: `exit ${code}` }));
  });
}

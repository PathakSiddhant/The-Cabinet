#!/usr/bin/env node
/**
 * Keeps the Cabinet running on http://localhost:4747.
 *
 *   node scripts/serve.mjs          (or: npm run serve)
 *
 * - Only one copy runs at a time (a pid file in data/runtime).
 * - Builds the web app first if it is missing or older than its source.
 * - Restarts the server if it ever stops, waiting a little longer each time it crashes quickly.
 * - Writes everything to data/runtime/cabinet.log, rotated at 5 MB.
 *
 * The Windows autostart (scripts/windows/install-autostart.ps1) launches this with no window.
 */
import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const runtime = path.join(process.env.CABINET_DATA_DIR ?? path.join(root, "data"), "runtime");
mkdirSync(runtime, { recursive: true });
const pidFile = path.join(runtime, "supervisor.pid");
const logFile = path.join(runtime, "cabinet.log");

// ---------------------------------------------------------------- one copy only
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
if (existsSync(pidFile)) {
  const pid = Number(readFileSync(pidFile, "utf8"));
  if (pid && pid !== process.pid && alive(pid)) {
    console.log(`The Cabinet is already running (supervisor ${pid}).`);
    process.exit(0);
  }
}
writeFileSync(pidFile, String(process.pid));

// ---------------------------------------------------------------------- logging
if (existsSync(logFile) && statSync(logFile).size > 5 * 1024 * 1024) renameSync(logFile, `${logFile}.1`);
const log = createWriteStream(logFile, { flags: "a" });
const stamp = () => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "medium", hour12: false }).format(new Date());
const say = (msg) => {
  const line = `[${stamp()} IST] ${msg}\n`;
  log.write(line);
  process.stdout.write(line);
};

// ---------------------------------------------------------- build if needed
function newest(dir) {
  let t = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    t = Math.max(t, e.isDirectory() ? newest(p) : statSync(p).mtimeMs);
  }
  return t;
}
const dist = path.join(root, "web", "dist", "index.html");
const stale = !existsSync(dist) || Math.max(newest(path.join(root, "web", "src")), newest(path.join(root, "web", "public"))) > statSync(dist).mtimeMs;
if (stale) {
  say("Building the web app");
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const b = spawnSync(npm, ["run", "build", "-w", "web"], { cwd: root, encoding: "utf8", shell: process.platform === "win32" });
  log.write(b.stdout ?? "");
  log.write(b.stderr ?? "");
  say(b.status === 0 ? "Build finished" : `Build failed (exit ${b.status}); serving the last good build if there is one`);
}

// ------------------------------------------------------------- run and restart
const tsx = path.join(root, "node_modules", "tsx", "dist", "cli.mjs");
let child = null;
let delay = 2000;
let stopping = false;

function start() {
  const started = Date.now();
  child = spawn(process.execPath, [tsx, "src/index.ts"], {
    cwd: path.join(root, "server"),
    env: { ...process.env, CABINET_ROLE: "main", CABINET_PORT: process.env.CABINET_PORT ?? "4747" },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  child.stdout.on("data", (d) => log.write(d));
  child.stderr.on("data", (d) => log.write(d));
  say(`Server started (pid ${child.pid})`);
  child.on("exit", (code, signal) => {
    if (stopping) return;
    const lived = Date.now() - started;
    // A long, healthy run resets the backoff; quick crashes back off up to a minute.
    delay = lived > 5 * 60_000 ? 2000 : Math.min(delay * 2, 60_000);
    say(`Server stopped (${signal ?? `exit ${code}`}); restarting in ${Math.round(delay / 1000)}s`);
    setTimeout(start, delay);
  });
}

function stop() {
  if (stopping) return;
  stopping = true;
  say("Stopping");
  if (child && child.exitCode === null) {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
    else child.kill("SIGTERM");
  }
  try {
    if (Number(readFileSync(pidFile, "utf8")) === process.pid) unlinkSync(pidFile);
  } catch {
    /* already gone */
  }
  setTimeout(() => process.exit(0), 300);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("SIGHUP", stop);

start();

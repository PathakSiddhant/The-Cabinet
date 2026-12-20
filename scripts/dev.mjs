#!/usr/bin/env node
/**
 * Runs the API (port 4747) and the web app with hot reload (port 4748) together.
 * Ctrl+C stops both.
 */
import { spawn } from "node:child_process";

const isWin = process.platform === "win32";
const procs = [
  ["server", ["run", "dev", "-w", "server"], "\x1b[33m"],
  ["web", ["run", "dev", "-w", "web"], "\x1b[36m"],
].map(([name, args, color]) => {
  const p = spawn(isWin ? "npm.cmd" : "npm", args, { stdio: ["ignore", "pipe", "pipe"], shell: isWin });
  const tag = `${color}${name.padEnd(6)}\x1b[0m`;
  const pipe = (stream, out) =>
    stream.on("data", (d) =>
      String(d)
        .split(/\r?\n/)
        .filter(Boolean)
        .forEach((line) => out.write(`${tag} ${line}\n`)),
    );
  pipe(p.stdout, process.stdout);
  pipe(p.stderr, process.stderr);
  p.on("exit", (code) => {
    console.log(`${tag} exited (${code ?? "signal"})`);
    shutdown();
  });
  return p;
});

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  for (const p of procs) {
    if (p.exitCode !== null) continue;
    if (isWin) spawn("taskkill", ["/pid", String(p.pid), "/t", "/f"], { stdio: "ignore" });
    else p.kill("SIGTERM");
  }
  setTimeout(() => process.exit(0), 500);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log("\n  The Cabinet is starting. Open http://localhost:4748\n");

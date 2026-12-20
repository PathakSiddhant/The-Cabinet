#!/usr/bin/env node
/**
 * First-run check for a fresh clone. Creates the private data folder and tells you,
 * in plain words, what is still missing. Changes nothing outside this folder.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = process.env.CABINET_DATA_DIR ?? path.join(root, "data");
const ok = (s) => console.log(`  \x1b[32m✓\x1b[0m ${s}`);
const todo = (s, hint) => console.log(`  \x1b[33m○\x1b[0m ${s}${hint ? `\n      ${hint}` : ""}`);

console.log("\n  The Cabinet: setup check\n");

const [major, minor] = process.versions.node.split(".").map(Number);
if (major > 22 || (major === 22 && minor >= 13)) ok(`Node ${process.versions.node}`);
else todo(`Node ${process.versions.node} is too old`, "Install Node 22.13 or newer (it ships the built-in SQLite the Cabinet uses).");

for (const dir of ["", "secrets", "runtime", "agents"]) mkdirSync(path.join(data, dir), { recursive: true });
ok(`Private data folder at ${path.relative(root, data) || data} (git-ignored)`);

existsSync(path.join(root, "node_modules")) ? ok("Dependencies installed") : todo("Dependencies not installed", "Run: npm install");

const claude = [path.join(os.homedir(), ".local", "bin", process.platform === "win32" ? "claude.exe" : "claude"), "claude"];
let version = null;
for (const bin of claude) {
  try {
    version = execFileSync(bin, ["--version"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    break;
  } catch {
    /* try the next */
  }
}
version ? ok(`Claude Code ${version}`) : todo("Claude Code not found", "Install it from https://claude.com/claude-code and run `claude` once to sign in. Ministers think with it, on your subscription.");

const agent = path.join(data, "agents", "balthazar");
existsSync(path.join(agent, "playbook.md")) ? ok("Balthazar's playbook") : todo("Balthazar's playbook", `Start the app once, then fill in ${path.relative(root, path.join(agent, "playbook.md"))}`);
existsSync(path.join(agent, "resume.pdf")) ? ok("Your resume") : todo("Your resume", `Put it at ${path.relative(root, path.join(agent, "resume.pdf"))}`);
existsSync(path.join(data, "secrets", "google-client.json")) ? ok("Google sign-in key") : todo("Gmail not connected yet", "Open Settings in the app and follow the three steps.");

console.log("\n  Then run: npm run dev   and open http://localhost:4748\n");

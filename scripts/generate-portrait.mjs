#!/usr/bin/env node
/**
 * Generates a minister's portrait with an Azure OpenAI image deployment.
 *
 *   node scripts/generate-portrait.mjs <agent-id> "<prompt>" [--size 1024x1024]
 *
 * Reads AZURE_GPT_IMAGE_* from .env.local (git-ignored). Never prints the key.
 * Writes web/public/agents/<agent-id>.png. Each call costs image credits: run it
 * once per minister, not in a loop.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadEnv() {
  const env = {};
  try {
    for (const line of readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    /* fall back to process.env */
  }
  return { ...env, ...process.env };
}

const [agentId, prompt] = process.argv.slice(2);
if (!agentId || !prompt) {
  console.error('Usage: node scripts/generate-portrait.mjs <agent-id> "<prompt>"');
  process.exit(1);
}
const sizeArg = process.argv.indexOf("--size");
const size = sizeArg > 0 ? process.argv[sizeArg + 1] : "1024x1024";

const env = loadEnv();
const endpoint = env.AZURE_GPT_IMAGE_ENDPOINT?.replace(/\/$/, "");
const deployment = env.AZURE_GPT_IMAGE_DEPLOYMENT;
const apiVersion = env.AZURE_GPT_IMAGE_API_VERSION ?? "2025-04-01-preview";
const key = env.AZURE_GPT_IMAGE_API_KEY;
if (!endpoint || !deployment || !key) {
  console.error("Missing AZURE_GPT_IMAGE_ENDPOINT, AZURE_GPT_IMAGE_DEPLOYMENT or AZURE_GPT_IMAGE_API_KEY in .env.local");
  process.exit(1);
}

const url = `${endpoint}/openai/deployments/${deployment}/images/generations?api-version=${apiVersion}`;
const started = Date.now();
const res = await fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json", "api-key": key },
  body: JSON.stringify({
    prompt,
    n: 1,
    size,
    quality: env.AZURE_GPT_IMAGE_QUALITY ?? "high",
    background: "transparent",
    output_format: "png",
  }),
});
const body = await res.json().catch(() => ({}));
if (!res.ok) {
  console.error(`Image request failed (${res.status}): ${body?.error?.message ?? "unknown error"}`);
  process.exit(1);
}
const b64 = body?.data?.[0]?.b64_json;
if (!b64) {
  console.error("No image returned.");
  process.exit(1);
}
const outDir = path.join(root, "web", "public", "agents");
mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, `${agentId}.png`);
writeFileSync(out, Buffer.from(b64, "base64"));
console.log(`Saved ${path.relative(root, out)} (${Math.round(Buffer.from(b64, "base64").length / 1024)} KB) in ${Math.round((Date.now() - started) / 1000)}s`);

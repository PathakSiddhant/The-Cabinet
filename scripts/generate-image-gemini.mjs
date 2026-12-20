#!/usr/bin/env node
/**
 * Generates an image with a Gemini image model (the preferred, cheaper route for portraits and art).
 *
 *   node scripts/generate-image-gemini.mjs <out.png> "<prompt>" [--model <id>] [--list]
 *
 * Reads GEMINI_API_KEY from .env.local (git-ignored). Never prints the key.
 * Without --model it asks the API which image models this key can use and picks the best one.
 * Gemini images have no transparency: for a cut-out character, ask for a flat #FF00FF background
 * and run scripts/cutout.py on the result.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const API = "https://generativelanguage.googleapis.com/v1beta";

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

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const key = loadEnv().GEMINI_API_KEY;
if (!key) {
  console.error("Missing GEMINI_API_KEY in .env.local");
  process.exit(1);
}
const headers = { "Content-Type": "application/json", "x-goog-api-key": key };

async function imageModels() {
  const res = await fetch(`${API}/models?pageSize=1000`, { headers });
  if (!res.ok) throw new Error(`Listing models failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  const { models = [] } = await res.json();
  const ids = models
    .filter((m) => /image/i.test(m.name) && (m.supportedGenerationMethods ?? []).includes("generateContent"))
    .map((m) => m.name.replace(/^models\//, ""));
  // Prefer "pro" over "flash", newer versions first.
  const score = (id) => (/pro/.test(id) ? 1000 : 0) + Number((id.match(/(\d+(?:\.\d+)?)/) ?? [0, 0])[1]) * 10 - (/preview|exp/.test(id) ? 1 : 0);
  return ids.sort((a, b) => score(b) - score(a));
}

if (args.includes("--list")) {
  console.log((await imageModels()).join("\n") || "No image models available to this key.");
  process.exit(0);
}

const [out, prompt] = args.filter((a, i) => !a.startsWith("--") && !(args[i - 1] ?? "").startsWith("--"));
if (!out || !prompt) {
  console.error('Usage: node scripts/generate-image-gemini.mjs <out.png> "<prompt>" [--model <id>] [--list]');
  process.exit(1);
}

const model = flag("--model") ?? (await imageModels())[0];
if (!model) {
  console.error("This key has no image model available.");
  process.exit(1);
}

const started = Date.now();
const res = await fetch(`${API}/models/${model}:generateContent`, {
  method: "POST",
  headers,
  body: JSON.stringify({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { responseModalities: ["IMAGE"] },
  }),
});
const body = await res.json().catch(() => ({}));
if (!res.ok) {
  console.error(`Gemini ${model} failed (${res.status}): ${JSON.stringify(body.error ?? body).slice(0, 400)}`);
  process.exit(1);
}
const part = body.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
if (!part) {
  console.error(`No image returned. Finish reason: ${body.candidates?.[0]?.finishReason ?? "unknown"}`);
  process.exit(1);
}
mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
writeFileSync(out, Buffer.from(part.inlineData.data, "base64"));
console.log(`Saved ${out} with ${model} in ${((Date.now() - started) / 1000).toFixed(1)}s`);

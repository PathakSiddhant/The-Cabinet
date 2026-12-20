import express, { Router } from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { HOST, PORT, ROLE, WEB_DIST } from "./config.js";
import { agentSummary, allAgents, getAgent, registerAgent } from "./core/agents.js";
import { attachSse } from "./core/bus.js";
import { probeClaude } from "./core/claude.js";
import { cancelRun, getRun, listEvents, listRuns, recentEvents, recoverInterruptedRuns } from "./core/runs.js";
import { authUrl, disconnect, googleStatus, handleCallback, saveClient } from "./integrations/google/oauth.js";
import balthazar from "./agents/balthazar/index.js";

// ------------------------------------------------------------------ the roster
// Every minister is registered here. Adding an agent = one folder in src/agents + one line below.
registerAgent(balthazar);

for (const a of allAgents()) await a.init();
// Only the main Cabinet cleans up after a restart; a dev server must not touch its runs.
if (ROLE === "main") recoverInterruptedRuns();

const app = express();
app.use(express.json({ limit: "2mb" }));

// The API can read and draft your mail. Refuse state-changing requests coming from any other website.
app.use((req, res, next) => {
  if (req.method === "GET" || req.method === "HEAD") return next();
  const origin = req.headers.origin;
  if (origin && !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin)) {
    return res.status(403).json({ error: "Cross-origin request refused" });
  }
  next();
});

const api = Router();

api.get("/health", (_req, res) => res.json({ ok: true, at: new Date().toISOString() }));

api.get("/system", async (_req, res) => {
  res.json({ claude: await probeClaude(), google: googleStatus(), port: PORT });
});

api.get("/agents", async (_req, res) => {
  res.json({ agents: await Promise.all(allAgents().map(agentSummary)) });
});

api.get("/runs", (req, res) => {
  res.json({ runs: listRuns({ agentId: req.query.agent as string | undefined, kind: req.query.kind as string | undefined, limit: Number(req.query.limit ?? 100) }) });
});

api.get("/runs/:id", (req, res) => {
  const run = getRun(req.params.id);
  if (!run) return res.status(404).json({ error: "Run not found" });
  res.json({ run, events: listEvents(run.id) });
});

api.post("/runs/:id/cancel", (req, res) => res.json({ ok: cancelRun(req.params.id) }));

api.get("/events/recent", (req, res) => res.json({ events: recentEvents(Number(req.query.limit ?? 80)) }));

api.get("/stream", (_req, res) => attachSse(res));

// Google connection
api.get("/google/status", (_req, res) => res.json(googleStatus()));
api.post("/google/client", (req, res) => {
  try {
    saveClient(req.body?.json ?? req.body);
    res.json(googleStatus());
  } catch (e) {
    res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
  }
});
api.get("/google/auth-url", (_req, res) => {
  try {
    res.json({ url: authUrl() });
  } catch (e) {
    res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
  }
});
api.post("/google/disconnect", async (_req, res) => {
  await disconnect();
  res.json(googleStatus());
});

// Agent-specific routes: /api/agents/:id/...
for (const a of allAgents()) {
  const r = Router();
  a.routes(r);
  api.use(`/agents/${a.manifest.id}`, r);
}
api.use("/agents/:id", (req, res) => res.status(404).json({ error: `No minister called ${req.params.id}` }));

app.use("/api", api);

// OAuth redirect target (Google sends the browser here after consent).
app.get("/oauth/google/callback", async (req, res) => {
  const page = (title: string, body: string, ok: boolean) => `<!doctype html><meta charset="utf-8"><title>${title}</title>
<body style="font-family:system-ui;background:#101512;color:#e8ece9;display:grid;place-items:center;height:100vh;margin:0">
<div style="max-width:28rem;text-align:center"><h1 style="font-weight:600;font-size:1.25rem">${title}</h1><p style="color:#a9b3ad;line-height:1.5">${body}</p>
<p style="color:#a9b3ad">You can close this window.</p></div>
<script>try{window.opener&&window.opener.postMessage({cabinet:"google",ok:${ok}},"*")}catch(e){};${ok ? "setTimeout(()=>window.close(),1200)" : ""}</script></body>`;
  if (req.query.error) return res.status(400).send(page("Gmail was not connected", `Google said: ${String(req.query.error)}`, false));
  try {
    const token = await handleCallback(String(req.query.code ?? ""), String(req.query.state ?? ""));
    res.send(page("Gmail connected", `The Cabinet can now read and draft mail for ${token.email ?? "your account"}. Nothing is ever sent without you.`, true));
  } catch (e) {
    res.status(400).send(page("Gmail was not connected", e instanceof Error ? e.message : String(e), false));
  }
});

// The built web app.
if (existsSync(WEB_DIST)) {
  app.use(express.static(WEB_DIST, { index: false, maxAge: "1h" }));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(WEB_DIST, "index.html")));
} else {
  app.get("/", (_req, res) => res.type("text").send("The Cabinet API is running. Build the web app with `npm run build`, or use `npm run dev`."));
}

// Loopback only, on both IPv4 and IPv6, so http://localhost works on every OS and nothing is exposed to the network.
app.listen(PORT, HOST, () => {
  console.log(`The Cabinet${ROLE === "dev" ? " (dev API)" : ""} is open at http://localhost:${PORT}  (ministers: ${allAgents().map((a) => a.manifest.name).join(", ")})`);
});
if (HOST === "127.0.0.1") {
  app.listen(PORT, "::1").on("error", () => {
    /* IPv6 loopback unavailable: IPv4 is enough */
  });
}

export { getAgent };

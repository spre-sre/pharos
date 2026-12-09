import express from "express";
import { loadStudioEnv } from "./env.js";
import {
  connectCluster,
  credentialRefHint,
  disconnectCluster,
  probeConnectClusterAllowlist,
} from "./cluster-connect.js";
import {
  callMcpTool,
  getMcpClient,
  listMcpTools,
  resetMcpClient,
  resolveConfig,
} from "./mcp.js";
import { saveRuntimeOverrides, loadRuntimeOverrides, runtimeConfigPath } from "./mcp-config.js";
import { runMcpConnectionTest } from "./mcp-diagnostics.js";
import { gatherMcpStatus } from "./mcp-status.js";
import { probeClusterAuth, type ClusterAuthResult } from "./cluster-auth.js";
import { buildClusterInventory } from "./cluster-inventory.js";
import { fetchListSources } from "./sources.js";

loadStudioEnv();

const app = express();
const PORT = Number(process.env.STUDIO_API_PORT ?? 3001);

app.use(express.json({ limit: "4mb" }));

app.get("/api/status", async (_req, res) => {
  try {
    const gathered = await gatherMcpStatus();
    res.json({
      pharos: gathered.pharos,
      health: gathered.health,
      connectivity: gathered.connectivity,
      mcp: {
        connected: gathered.mcp.ready,
        ready: gathered.mcp.ready,
        authProbe: gathered.mcp.authProbe,
        serverInfo: gathered.mcp.serverInfo,
        toolCount: gathered.mcp.toolCount,
        error: gathered.mcp.error,
        sources: gathered.mcp.sources,
        capabilities: gathered.mcp.capabilities,
        lastSuccess: gathered.mcp.lastSuccess,
        session: gathered.mcp.session,
      },
    });
  } catch (e) {
    res.status(500).json({
      error: e instanceof Error ? e.message : String(e),
    });
  }
});

app.get("/api/mcp/config", (_req, res) => {
  const c = resolveConfig();
  const runtime = loadRuntimeOverrides();
  res.json({
    mcpUrl: c.mcpUrl,
    healthUrl: c.healthUrl,
    authConfigured: Boolean(c.token),
    authMode: c.token ? "bearer" : "none",
    transport: "streamable-http",
    configSource: c.configSource ?? "environment",
    runtimeFile: runtimeConfigPath(),
    runtimeOverrides: runtime,
    tokenConfigurable: false,
    tokenHint:
      "Set PHAROS_HTTP_TOKEN or LUMINO_HTTP_TOKEN in studio/.env.local (see ./scripts/run-pharos-studio.sh). Tokens are not stored via this API.",
  });
});

app.put("/api/mcp/config", (req, res) => {
  const body = req.body as { mcpUrl?: string; healthUrl?: string };
  try {
    saveRuntimeOverrides({
      mcpUrl: typeof body.mcpUrl === "string" ? body.mcpUrl : undefined,
      healthUrl: typeof body.healthUrl === "string" ? body.healthUrl : undefined,
    });
    resetMcpClient();
    const c = resolveConfig();
    res.json({
      ok: true,
      mcpUrl: c.mcpUrl,
      healthUrl: c.healthUrl,
      message: "Runtime MCP targets updated. Session reset — run Test MCP Connection to verify.",
    });
  } catch (e) {
    res.status(400).json({
      ok: false,
      error: e instanceof Error ? e.message : String(e),
    });
  }
});

app.post("/api/mcp/test", async (req, res) => {
  const resetSession = req.body?.resetSession === true;
  try {
    const result = await runMcpConnectionTest(resolveConfig(), { resetSession });
    res.status(result.ok ? 200 : 502).json(result);
  } catch (e) {
    res.status(500).json({
      ok: false,
      error: e instanceof Error ? e.message : String(e),
      steps: [],
    });
  }
});

app.post("/api/mcp/reconnect", async (_req, res) => {
  resetMcpClient();
  try {
    const result = await runMcpConnectionTest(resolveConfig(), { resetSession: true });
    res.status(result.ok ? 200 : 502).json(result);
  } catch (e) {
    res.status(500).json({
      ok: false,
      error: e instanceof Error ? e.message : String(e),
    });
  }
});

app.post("/api/mcp/reset", (_req, res) => {
  resetMcpClient();
  res.json({ ok: true });
});

app.get("/api/clusters/inventory", async (req, res) => {
  const selectedClusterId =
    typeof req.query.selectedClusterId === "string" ? req.query.selectedClusterId : undefined;
  const probeAuth = req.query.probeAuth !== "false";
  try {
    const c = await getMcpClient(resolveConfig());
    const payload = await fetchListSources(c);
    const k8s = payload.sources.filter((s) => s.adapter === "kubernetes");
    const inventory = await buildClusterInventory(k8s, { probeAuth, selectedClusterId });
    res.json(inventory);
  } catch (e) {
    res.status(502).json({ error: e instanceof Error ? e.message : String(e) });
  }
});

app.get("/api/clusters/auth", async (req, res) => {
  const source = typeof req.query.source === "string" ? req.query.source : "";
  try {
    const auth = await probeClusterAuth(source);
    res.json(auth);
  } catch (e) {
    res.status(502).json({
      authenticated: false,
      code: "mcp_error",
      message: e instanceof Error ? e.message : String(e),
      source,
      studioManaged: false,
    } satisfies ClusterAuthResult);
  }
});

app.get("/api/sources", async (_req, res) => {
  try {
    const c = await getMcpClient(resolveConfig());
    const payload = await fetchListSources(c);
    res.json(payload);
  } catch (e) {
    res.status(502).json({ error: e instanceof Error ? e.message : String(e) });
  }
});

app.get("/api/clusters/preflight", async (_req, res) => {
  try {
    const probe = await probeConnectClusterAllowlist();
    res.json(probe);
  } catch (e) {
    res.status(502).json({
      ok: false,
      error: e instanceof Error ? e.message : String(e),
      restartHint: "./scripts/run-pharos-studio.sh --replace",
    });
  }
});

app.post("/api/clusters/connect", async (req, res) => {
  const body = req.body as {
    displayName?: string;
    ocLoginCommand?: string;
    server?: string;
    token?: string;
  };
  if (!body.displayName?.trim()) {
    res.status(400).json({ ok: false, error: "displayName is required" });
    return;
  }
  try {
    const result = await connectCluster({
      displayName: body.displayName.trim(),
      ocLoginCommand: body.ocLoginCommand,
      server: body.server,
      token: body.token,
    });
    res.status(result.ok ? 200 : 502).json({ ...result, securityNote: credentialRefHint() });
  } catch (e) {
    res.status(502).json({ ok: false, error: e instanceof Error ? e.message : String(e) });
  }
});

app.post("/api/clusters/disconnect", async (req, res) => {
  const { name } = req.body as { name?: string };
  if (!name) {
    res.status(400).json({ error: "name required" });
    return;
  }
  try {
    const result = await disconnectCluster(name);
    res.json({ result });
  } catch (e) {
    res.status(502).json({ error: e instanceof Error ? e.message : String(e) });
  }
});

app.get("/api/tools", async (_req, res) => {
  try {
    const c = await getMcpClient(resolveConfig());
    const tools = await listMcpTools(c);
    res.json({ tools });
  } catch (e) {
    res.status(502).json({
      error: e instanceof Error ? e.message : String(e),
    });
  }
});

app.post("/api/tools/call", async (req, res) => {
  const { name, arguments: args } = req.body as {
    name?: string;
    arguments?: Record<string, unknown>;
  };
  if (!name || typeof name !== "string") {
    res.status(400).json({ error: "name is required" });
    return;
  }
  const started = performance.now();
  try {
    const c = await getMcpClient(resolveConfig());
    const result = await callMcpTool(c, name, args ?? {});
    const hasErr =
      result &&
      typeof result === "object" &&
      "error" in (result as object) &&
      (result as { error?: unknown }).error;
    res.json({
      result,
      ok: !hasErr,
      durationMs: Math.round(performance.now() - started),
    });
  } catch (e) {
    res.status(502).json({
      error: e instanceof Error ? e.message : String(e),
      durationMs: Math.round(performance.now() - started),
    });
  }
});

app.listen(PORT, "127.0.0.1", () => {
  const cfg = resolveConfig();
  console.log(`Pharos Studio API on http://127.0.0.1:${PORT}`);
  console.log(`  MCP target: ${cfg.mcpUrl}`);
  console.log(`  Bearer token: ${cfg.token ? "configured (env)" : "not set"}`);
});
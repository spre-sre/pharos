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
  probeHealth,
  probeMcpAuth,
  resetMcpClient,
  resolveConfig,
} from "./mcp.js";
import { probeClusterAuth, type ClusterAuthResult } from "./cluster-auth.js";
import { buildClusterInventory } from "./cluster-inventory.js";
import { fetchListSources, summarizeCapabilities } from "./sources.js";

loadStudioEnv();

const app = express();
const PORT = Number(process.env.STUDIO_API_PORT ?? 3001);

app.use(express.json({ limit: "4mb" }));

function publicConfig() {
  const c = resolveConfig();
  return {
    mcpUrl: c.mcpUrl,
    healthUrl: c.healthUrl,
    authConfigured: Boolean(c.token),
    authMode: c.token ? "bearer" : "none",
  };
}

app.get("/api/status", async (_req, res) => {
  const config = resolveConfig();
  const health = await probeHealth(config.healthUrl);
  const mcpProbe = await probeMcpAuth(config);

  let mcpConnected = false;
  let serverInfo: { name?: string; version?: string } | null = null;
  let toolCount: number | null = null;
  let mcpError: string | undefined;

  let sources: unknown = null;
  let capabilities: Record<string, unknown> | null = null;

  if (health.ok && mcpProbe.authenticated) {
    try {
      const c = await getMcpClient(config);
      const init = c.getServerVersion();
      serverInfo = init
        ? { name: init.name, version: init.version }
        : null;
      toolCount = (await listMcpTools(c)).length;
      mcpConnected = true;
      try {
        const parsed = await fetchListSources(c);
        sources = parsed;
        const defaultK8s = parsed.sources.find((s) => s.adapter === "kubernetes");
        const defaultName = defaultK8s?.name ?? "";
        capabilities = {
          ...summarizeCapabilities(parsed, defaultName),
          kubernetesSources: parsed.sources.filter((s) => s.adapter === "kubernetes"),
          tektonToolsAvailable: toolCount,
          connectedCount: parsed.sources.filter(
            (s) => s.adapter === "kubernetes" && s.connection === "connected",
          ).length,
        };
      } catch {
        capabilities = null;
      }
    } catch (e) {
      mcpError = e instanceof Error ? e.message : String(e);
      resetMcpClient();
    }
  } else if (!mcpProbe.authenticated) {
    const needsToken = mcpProbe.status === 401;
    const noTokenConfigured = !config.token;
    mcpError = needsToken
      ? noTokenConfigured
        ? "MCP requires Bearer auth but PHAROS_HTTP_TOKEN is not set on the Studio API. " +
          "Use ./scripts/run-pharos-studio.sh or set studio/.env.local"
        : "MCP rejected credentials (401). PHAROS_HTTP_TOKEN must match LUMINO_HTTP_TOKEN on Pharos."
      : mcpProbe.error ?? `MCP probe failed (HTTP ${mcpProbe.status ?? "?"})`;
  } else if (health.ok && !config.token && mcpProbe.status === 401) {
    mcpError =
      "Pharos is serving with authentication but Studio has no token configured.";
  }

  res.json({
    pharos: publicConfig(),
    health,
    mcp: {
      connected: mcpConnected,
      authProbe: mcpProbe,
      serverInfo,
      toolCount,
      error: mcpError,
      sources,
      capabilities,
    },
  });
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
      restartHint:
        "./scripts/run-pharos-studio.sh --replace",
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
  const cfg = publicConfig();
  console.log(`Pharos Studio API on http://127.0.0.1:${PORT}`);
  console.log(`  MCP target: ${cfg.mcpUrl}`);
  console.log(`  Bearer token: ${cfg.authConfigured ? "configured (env)" : "not set"}`);
});
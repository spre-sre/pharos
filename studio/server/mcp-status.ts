import {
  getLastMcpSuccess,
  getMcpClient,
  getMcpSessionMeta,
  listMcpTools,
  probeHealth,
  probeMcpAuth,
  resetMcpClient,
  resolveConfig,
  type PharosConnectionConfig,
} from "./mcp.js";
import { fetchListSources, summarizeCapabilities } from "./sources.js";

export type ConnectivityLayer = {
  ok: boolean;
  label: string;
  detail?: string;
  error?: string;
  latencyMs?: number;
  httpStatus?: number;
};

export type McpConnectivity = {
  studioApi: ConnectivityLayer;
  pharosHealth: ConnectivityLayer;
  mcpReachable: ConnectivityLayer;
  mcpAuth: ConnectivityLayer & { configured: boolean };
  mcpSession: ConnectivityLayer & {
    serverInfo: { name?: string; version?: string } | null;
    protocolVersion: string | null;
    transport: string;
    cached: boolean;
  };
  mcpTools: ConnectivityLayer & { toolCount: number | null };
};

export type GatheredMcpStatus = {
  pharos: {
    mcpUrl: string;
    healthUrl: string;
    authConfigured: boolean;
    authMode: string;
    transport: string;
    configSource: string;
  };
  health: { ok: boolean; status?: number; body?: unknown; error?: string; latencyMs?: number };
  connectivity: McpConnectivity;
  mcp: {
    ready: boolean;
    authProbe: { authenticated: boolean; status?: number; error?: string; latencyMs?: number };
    serverInfo: { name?: string; version?: string } | null;
    toolCount: number | null;
    error?: string;
    sources: unknown;
    capabilities: Record<string, unknown> | null;
    lastSuccess: ReturnType<typeof getLastMcpSuccess>;
    session: ReturnType<typeof getMcpSessionMeta>;
  };
};

function publicConfig(c: PharosConnectionConfig) {
  return {
    mcpUrl: c.mcpUrl,
    healthUrl: c.healthUrl,
    authConfigured: Boolean(c.token),
    authMode: c.token ? "bearer" : "none",
    transport: "streamable-http",
    configSource: c.configSource ?? "environment",
  };
}

export async function gatherMcpStatus(): Promise<GatheredMcpStatus> {
  const config = resolveConfig();
  const healthStart = performance.now();
  const health = await probeHealth(config.healthUrl);
  const healthLatency = Math.round(performance.now() - healthStart);

  const mcpProbe = await probeMcpAuth(config);
  const meta = getMcpSessionMeta();

  const connectivity: McpConnectivity = {
    studioApi: {
      ok: true,
      label: "Studio API",
      detail: "Browser → Studio backend",
    },
    pharosHealth: {
      ok: health.ok,
      label: "Pharos health",
      detail: health.ok ? config.healthUrl : undefined,
      error: health.error ?? (!health.ok ? `HTTP ${health.status ?? "?"}` : undefined),
      latencyMs: healthLatency,
      httpStatus: health.status,
    },
    mcpReachable: {
      ok: !mcpProbe.error,
      label: "MCP endpoint",
      detail: config.mcpUrl,
      error: mcpProbe.error,
      latencyMs: mcpProbe.latencyMs,
      httpStatus: mcpProbe.status,
    },
    mcpAuth: {
      ok: mcpProbe.authenticated && mcpProbe.status !== 401,
      label: "MCP authentication",
      configured: Boolean(config.token),
      detail: config.token ? "Bearer token configured" : "No token in Studio API env",
      error:
        mcpProbe.status === 401
          ? "401 Unauthorized — token missing or mismatched"
          : mcpProbe.error,
      httpStatus: mcpProbe.status,
    },
    mcpSession: {
      ok: meta.clientCached && meta.connectedAt !== null,
      label: "MCP session",
      serverInfo: null,
      protocolVersion: meta.protocolVersion,
      transport: meta.transport,
      cached: meta.clientCached,
      detail: meta.clientCached ? "Cached session in Studio API" : "No active session (lazy connect)",
    },
    mcpTools: {
      ok: false,
      label: "MCP tools",
      toolCount: null,
      detail: undefined,
    },
  };

  let mcpReady = false;
  let serverInfo: { name?: string; version?: string } | null = null;
  let toolCount: number | null = null;
  let mcpError: string | undefined;
  let sources: unknown = null;
  let capabilities: Record<string, unknown> | null = null;

  const canInitSession =
    health.ok && connectivity.mcpReachable.ok && connectivity.mcpAuth.ok;

  if (canInitSession) {
    try {
      const c = await getMcpClient(config);
      const init = c.getServerVersion();
      serverInfo = init ? { name: init.name, version: init.version } : null;
      const sm = getMcpSessionMeta();
      connectivity.mcpSession.ok = true;
      connectivity.mcpSession.serverInfo = serverInfo;
      connectivity.mcpSession.protocolVersion = sm.protocolVersion;
      connectivity.mcpSession.detail = serverInfo
        ? `${serverInfo.name} ${serverInfo.version ?? ""}`.trim()
        : "Session initialized";

      toolCount = (await listMcpTools(c)).length;
      connectivity.mcpTools.ok = toolCount > 0;
      connectivity.mcpTools.toolCount = toolCount;
      connectivity.mcpTools.detail = `${toolCount} tools`;
      mcpReady = toolCount > 0;

      try {
        const parsed = await fetchListSources(c);
        sources = parsed;
        const defaultK8s = parsed.sources.find((s) => s.adapter === "kubernetes");
        const defaultName = defaultK8s?.name ?? "";
        capabilities = {
          ...summarizeCapabilities(parsed, defaultName),
          kubernetesSources: parsed.sources.filter((s) => s.adapter === "kubernetes"),
          tektonToolsAvailable: toolCount,
          pharosConnectedKubernetes: parsed.sources.filter(
            (s) => s.adapter === "kubernetes" && s.connection === "connected",
          ).length,
        };
      } catch {
        capabilities = null;
      }
    } catch (e) {
      mcpError = e instanceof Error ? e.message : String(e);
      connectivity.mcpSession.ok = false;
      connectivity.mcpSession.error = mcpError;
      resetMcpClient();
    }
  } else {
    if (!health.ok) mcpError = connectivity.pharosHealth.error;
    else if (!connectivity.mcpReachable.ok) mcpError = connectivity.mcpReachable.error;
    else if (!connectivity.mcpAuth.ok) mcpError = connectivity.mcpAuth.error;
    else mcpError = "MCP prerequisites not met";
  }

  return {
    pharos: publicConfig(config),
    health: { ...health, latencyMs: healthLatency },
    connectivity,
    mcp: {
      ready: mcpReady,
      authProbe: mcpProbe,
      serverInfo,
      toolCount,
      error: mcpError,
      sources,
      capabilities,
      lastSuccess: getLastMcpSuccess(),
      session: getMcpSessionMeta(),
    },
  };
}
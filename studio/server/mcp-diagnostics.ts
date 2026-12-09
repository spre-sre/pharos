import {
  getMcpClient,
  listMcpTools,
  probeHealth,
  probeMcpAuth,
  resetMcpClient,
  getMcpSessionMeta,
  recordMcpSuccess,
  type PharosConnectionConfig,
} from "./mcp.js";
import { fetchListSources } from "./sources.js";

export type DiagnosticLayer =
  | "studio_api"
  | "pharos_health"
  | "mcp_network"
  | "mcp_auth"
  | "mcp_session"
  | "mcp_tools"
  | "mcp_tool_execution";

export type DiagnosticStep = {
  id: string;
  layer: DiagnosticLayer;
  label: string;
  ok: boolean;
  durationMs: number;
  detail?: string;
  error?: string;
  httpStatus?: number;
};

export type McpConnectionTestResult = {
  ok: boolean;
  testedAt: string;
  config: {
    mcpUrl: string;
    healthUrl: string;
    authConfigured: boolean;
    transport: string;
    configSource: "environment" | "runtime_override" | "mixed";
  };
  steps: DiagnosticStep[];
  failedLayer?: DiagnosticLayer;
  serverInfo: { name?: string; version?: string } | null;
  protocolVersion: string | null;
  toolCount: number | null;
  profile: string | null;
  extensions: Array<{ name: string; configured: string; state: string }> | null;
  listSourcesSummary: {
    kubernetesSources: number;
    connectedKubernetes: number;
  } | null;
  lastError?: string;
};

function step(
  partial: Omit<DiagnosticStep, "ok"> & { ok: boolean },
): DiagnosticStep {
  return partial;
}

export async function runMcpConnectionTest(
  config: PharosConnectionConfig,
  opts?: { resetSession?: boolean },
): Promise<McpConnectionTestResult> {
  const testedAt = new Date().toISOString();
  const steps: DiagnosticStep[] = [];
  let failedLayer: DiagnosticLayer | undefined;
  let serverInfo: { name?: string; version?: string } | null = null;
  let protocolVersion: string | null = null;
  let toolCount: number | null = null;
  let profile: string | null = null;
  let extensions: Array<{ name: string; configured: string; state: string }> | null = null;
  let listSourcesSummary: McpConnectionTestResult["listSourcesSummary"] = null;
  let lastError: string | undefined;

  const fail = (layer: DiagnosticLayer, message: string) => {
    if (!failedLayer) failedLayer = layer;
    lastError = message;
  };

  steps.push(
    step({
      id: "studio_api",
      layer: "studio_api",
      label: "Studio API",
      ok: true,
      durationMs: 0,
      detail: "Request handled by Studio backend on 127.0.0.1",
    }),
  );

  const healthStart = performance.now();
  const health = await probeHealth(config.healthUrl);
  const healthMs = Math.round(performance.now() - healthStart);
  const healthOk = health.ok;
  steps.push(
    step({
      id: "pharos_health",
      layer: "pharos_health",
      label: "Pharos /health",
      ok: healthOk,
      durationMs: healthMs,
      httpStatus: health.status,
      detail: healthOk ? "Health endpoint returned success" : undefined,
      error: health.error ?? (!healthOk ? `HTTP ${health.status ?? "error"}` : undefined),
    }),
  );
  if (!healthOk) fail("pharos_health", health.error ?? `Health check failed (${health.status})`);

  const netStart = performance.now();
  const authProbe = await probeMcpAuth(config);
  const netMs = Math.round(performance.now() - netStart);
  const reachable = !authProbe.error;
  steps.push(
    step({
      id: "mcp_network",
      layer: "mcp_network",
      label: "MCP endpoint reachable",
      ok: reachable,
      durationMs: netMs,
      httpStatus: authProbe.status,
      detail: reachable ? `POST ${config.mcpUrl}` : undefined,
      error: authProbe.error,
    }),
  );
  if (!reachable) fail("mcp_network", authProbe.error ?? "Cannot reach MCP endpoint");

  const authConfigured = Boolean(config.token);
  const authValid = authProbe.authenticated && authProbe.status !== 401;
  steps.push(
    step({
      id: "mcp_auth_config",
      layer: "mcp_auth",
      label: "Authentication configured",
      ok: authConfigured || authProbe.status !== 401,
      durationMs: 0,
      detail: authConfigured ? "Bearer token set in Studio API env" : "No token in env (OK if Pharos has no auth)",
      error:
        !authConfigured && authProbe.status === 401
          ? "Pharos requires Bearer auth but PHAROS_HTTP_TOKEN / LUMINO_HTTP_TOKEN is not set"
          : undefined,
    }),
  );
  steps.push(
    step({
      id: "mcp_auth_probe",
      layer: "mcp_auth",
      label: "Authentication accepted",
      ok: authValid,
      durationMs: 0,
      httpStatus: authProbe.status,
      detail:
        authProbe.status === 401
          ? undefined
          : authProbe.status
            ? `MCP HTTP ${authProbe.status} (not 401)`
            : "Probe completed",
      error:
        authProbe.status === 401
          ? "MCP returned 401 — token missing or does not match LUMINO_HTTP_TOKEN on Pharos"
          : authProbe.error,
    }),
  );
  if (!authValid) {
    fail("mcp_auth", steps[steps.length - 1]!.error ?? "Authentication failed");
  }

  if (failedLayer) {
    return {
      ok: false,
      testedAt,
      config: publicTestConfig(config),
      steps,
      failedLayer,
      serverInfo,
      protocolVersion,
      toolCount,
      profile,
      extensions,
      listSourcesSummary,
      lastError,
    };
  }

  if (opts?.resetSession) resetMcpClient();

  const sessStart = performance.now();
  try {
    const client = await getMcpClient(config);
    const meta = getMcpSessionMeta();
    serverInfo = client.getServerVersion() ?? null;
    protocolVersion = meta?.protocolVersion ?? null;
    const sessMs = Math.round(performance.now() - sessStart);
    steps.push(
      step({
        id: "mcp_session",
        layer: "mcp_session",
        label: "MCP session initialized",
        ok: true,
        durationMs: sessMs,
        detail: serverInfo
          ? `Server ${serverInfo.name ?? "?"} ${serverInfo.version ?? ""}`.trim()
          : "Streamable HTTP session active",
      }),
    );
    recordMcpSuccess("session_init", sessMs);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    steps.push(
      step({
        id: "mcp_session",
        layer: "mcp_session",
        label: "MCP session initialized",
        ok: false,
        durationMs: Math.round(performance.now() - sessStart),
        error: msg,
      }),
    );
    fail("mcp_session", msg);
    resetMcpClient();
    return {
      ok: false,
      testedAt,
      config: publicTestConfig(config),
      steps,
      failedLayer,
      serverInfo,
      protocolVersion,
      toolCount,
      profile,
      extensions,
      listSourcesSummary,
      lastError,
    };
  }

  const toolsStart = performance.now();
  try {
    const client = await getMcpClient(config);
    const tools = await listMcpTools(client);
    toolCount = tools.length;
    const toolsMs = Math.round(performance.now() - toolsStart);
    steps.push(
      step({
        id: "mcp_tools_list",
        layer: "mcp_tools",
        label: "tools/list",
        ok: toolCount > 0,
        durationMs: toolsMs,
        detail: `${toolCount} tools discovered`,
        error: toolCount === 0 ? "Tool list empty" : undefined,
      }),
    );
    recordMcpSuccess("tools/list", toolsMs);
    if (toolCount === 0) fail("mcp_tools", "No tools returned");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    steps.push(
      step({
        id: "mcp_tools_list",
        layer: "mcp_tools",
        label: "tools/list",
        ok: false,
        durationMs: Math.round(performance.now() - toolsStart),
        error: msg,
      }),
    );
    fail("mcp_tools", msg);
    return {
      ok: false,
      testedAt,
      config: publicTestConfig(config),
      steps,
      failedLayer,
      serverInfo,
      protocolVersion,
      toolCount,
      profile,
      extensions,
      listSourcesSummary,
      lastError,
    };
  }

  const callStart = performance.now();
  try {
    const client = await getMcpClient(config);
    const sources = await fetchListSources(client);
    profile = sources.profile ?? null;
    extensions = sources.extensions ?? null;
    const k8s = sources.sources.filter((s) => s.adapter === "kubernetes");
    const connected = k8s.filter((s) => s.connection === "connected");
    listSourcesSummary = {
      kubernetesSources: k8s.length,
      connectedKubernetes: connected.length,
    };
    const valid = Array.isArray(sources.sources);
    const callMs = Math.round(performance.now() - callStart);
    steps.push(
      step({
        id: "mcp_tool_list_sources",
        layer: "mcp_tool_execution",
        label: "list_sources (read-only)",
        ok: valid,
        durationMs: callMs,
        detail: valid
          ? `profile=${profile ?? "?"}, ${listSourcesSummary.kubernetesSources} k8s source(s), ${listSourcesSummary.connectedKubernetes} connected`
          : undefined,
        error: valid ? undefined : "list_sources returned an error payload",
      }),
    );
    recordMcpSuccess("list_sources", callMs);
    if (!valid) fail("mcp_tool_execution", "list_sources failed");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    steps.push(
      step({
        id: "mcp_tool_list_sources",
        layer: "mcp_tool_execution",
        label: "list_sources (read-only)",
        ok: false,
        durationMs: Math.round(performance.now() - callStart),
        error: msg,
      }),
    );
    fail("mcp_tool_execution", msg);
  }

  return {
    ok: !failedLayer,
    testedAt,
    config: publicTestConfig(config),
    steps,
    failedLayer,
    serverInfo,
    protocolVersion,
    toolCount,
    profile,
    extensions,
    listSourcesSummary,
    lastError,
  };
}

function publicTestConfig(config: PharosConnectionConfig): McpConnectionTestResult["config"] {
  return {
    mcpUrl: config.mcpUrl,
    healthUrl: config.healthUrl,
    authConfigured: Boolean(config.token),
    transport: "streamable-http",
    configSource: config.configSource ?? "environment",
  };
}
export type SourceRow = {
  name: string;
  adapter: string;
  capabilities: string[];
  state: string;
  connection?: string;
};

export type ListSourcesPayload = {
  profile?: string;
  sources: SourceRow[];
  extensions?: Array<{ name: string; configured: string; state: string }>;
  extension_instances?: Record<string, Record<string, string>>;
};

export type ClusterConnectionStatus =
  | "authenticated"
  | "auth_required"
  | "disconnected"
  | "forbidden"
  | "tls_error"
  | "network_error"
  | "unknown";

export type ContextBinding = {
  pharosSource: string;
  kubeContext: string;
  contextDefaultNamespace?: string;
  pharosConnection?: string;
};

export type ClusterGroup = {
  id: string;
  displayName: string;
  server: string;
  serverNormalized: string;
  userIdentity: string;
  studioManaged: boolean;
  contexts: ContextBinding[];
  currentKubeContext?: string;
  routingSource: string;
  status: ClusterConnectionStatus;
  contextCount: number;
};

export type ClusterInventoryPayload = {
  clusters: ClusterGroup[];
  pharosKubernetesSources: SourceRow[];
  defaultK8sName: string;
  currentKubeContext?: string;
  selectedClusterValid: boolean;
};

export type ClusterAuthResult = {
  authenticated: boolean;
  code:
    | "ok"
    | "authentication_failed"
    | "forbidden"
    | "tls_error"
    | "network_error"
    | "unknown_source"
    | "unreachable"
    | "mcp_error";
  httpStatus?: number;
  message?: string;
  source: string;
  credentialOrigin?: string;
  studioManaged: boolean;
};

export type ConnectivityLayer = {
  ok: boolean;
  label: string;
  detail?: string;
  error?: string;
  latencyMs?: number;
  httpStatus?: number;
  configured?: boolean;
  toolCount?: number | null;
  serverInfo?: { name?: string; version?: string } | null;
  protocolVersion?: string | null;
  transport?: string;
  cached?: boolean;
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

export type McpLastSuccess = {
  at: string;
  operation: string;
  latencyMs: number;
};

export type StudioStatus = {
  pharos: {
    mcpUrl: string;
    healthUrl: string;
    authConfigured: boolean;
    authMode: string;
    transport?: string;
    configSource?: string;
  };
  health: { ok: boolean; status?: number; body?: unknown; error?: string; latencyMs?: number };
  connectivity?: McpConnectivity;
  mcp: {
    connected: boolean;
    ready?: boolean;
    authProbe: { authenticated: boolean; status?: number; error?: string; latencyMs?: number };
    serverInfo: { name?: string; version?: string } | null;
    toolCount: number | null;
    error?: string;
    sources?: ListSourcesPayload;
    capabilities?: Record<string, unknown>;
    lastSuccess?: McpLastSuccess | null;
    session?: {
      transport: string;
      protocolVersion: string | null;
      connectedAt: string | null;
      clientCached: boolean;
    };
  };
};

export type McpConfigPayload = {
  mcpUrl: string;
  healthUrl: string;
  authConfigured: boolean;
  authMode: string;
  transport: string;
  configSource: string;
  runtimeFile: string;
  runtimeOverrides: { mcpUrl?: string; healthUrl?: string };
  tokenConfigurable: boolean;
  tokenHint: string;
};

export type DiagnosticStep = {
  id: string;
  layer: string;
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
    configSource: string;
  };
  steps: DiagnosticStep[];
  failedLayer?: string;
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

export async function fetchStatus(): Promise<StudioStatus> {
  const res = await fetch("/api/status");
  if (!res.ok) throw new Error(`status ${res.status}`);
  return res.json();
}

export async function fetchClusterInventory(
  selectedClusterId?: string,
): Promise<ClusterInventoryPayload> {
  const q = selectedClusterId
    ? `?selectedClusterId=${encodeURIComponent(selectedClusterId)}`
    : "";
  const res = await fetch(`/api/clusters/inventory${q}`);
  if (!res.ok) throw new Error(`inventory ${res.status}`);
  return res.json();
}

export async function fetchClusterAuth(source = ""): Promise<ClusterAuthResult> {
  const q = source ? `?source=${encodeURIComponent(source)}` : "";
  const res = await fetch(`/api/clusters/auth${q}`);
  return res.json();
}

export async function fetchSources(): Promise<ListSourcesPayload> {
  const res = await fetch("/api/sources");
  if (!res.ok) throw new Error(`sources ${res.status}`);
  return res.json();
}

export type McpTool = {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
};

export async function fetchTools(): Promise<McpTool[]> {
  const res = await fetch("/api/tools");
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `tools ${res.status}`);
  }
  const data = await res.json();
  return data.tools ?? [];
}

export type ToolCallResult = {
  result?: unknown;
  error?: string;
  durationMs: number;
  ok?: boolean;
};

export async function callTool(
  name: string,
  args: Record<string, unknown>,
): Promise<ToolCallResult> {
  const res = await fetch("/api/tools/call", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, arguments: args }),
  });
  const data = await res.json();
  if (!res.ok) {
    return { error: data.error ?? `call failed (${res.status})`, durationMs: data.durationMs ?? 0 };
  }
  return data as ToolCallResult;
}

export type ConnectClusterResult = {
  ok: boolean;
  name?: string;
  error?: string;
  hint?: string;
  validation?: { ok: boolean; error?: string };
  connect?: unknown;
};

export type ConnectPreflightResult = {
  ok: boolean;
  credentialsRoot?: string;
  code?: string;
  restartHint?: string;
  error?: string;
};

export async function fetchConnectPreflight(): Promise<ConnectPreflightResult> {
  const res = await fetch("/api/clusters/preflight");
  return res.json();
}

export async function connectClusterApi(body: {
  displayName: string;
  ocLoginCommand?: string;
  server?: string;
  token?: string;
}): Promise<ConnectClusterResult> {
  const res = await fetch("/api/clusters/connect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

export async function disconnectClusterApi(name: string): Promise<void> {
  await fetch("/api/clusters/disconnect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
}

export async function resetMcpSession(): Promise<void> {
  await fetch("/api/mcp/reset", { method: "POST" });
}

export async function fetchMcpConfig(): Promise<McpConfigPayload> {
  const res = await fetch("/api/mcp/config");
  if (!res.ok) throw new Error(`mcp config ${res.status}`);
  return res.json();
}

export async function updateMcpConfig(body: {
  mcpUrl?: string;
  healthUrl?: string;
}): Promise<{ ok: boolean; message?: string; error?: string }> {
  const res = await fetch("/api/mcp/config", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

export async function testMcpConnection(opts?: {
  resetSession?: boolean;
}): Promise<McpConnectionTestResult> {
  const res = await fetch("/api/mcp/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resetSession: opts?.resetSession ?? false }),
  });
  const data = (await res.json()) as McpConnectionTestResult;
  if (!data.steps) throw new Error(data.lastError ?? `MCP test failed (${res.status})`);
  return data;
}

export async function reconnectMcp(): Promise<McpConnectionTestResult> {
  const res = await fetch("/api/mcp/reconnect", { method: "POST" });
  return res.json();
}
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { loadRuntimeOverrides } from "./mcp-config.js";
import { unwrapPharosPayload } from "./unwrap.js";

export type PharosConnectionConfig = {
  mcpUrl: string;
  token?: string;
  healthUrl: string;
  configSource?: "environment" | "runtime_override" | "mixed";
};

export function resolveConfig(): PharosConnectionConfig {
  const runtime = loadRuntimeOverrides();
  const envBase = process.env.PHAROS_MCP_URL;
  const base = runtime.mcpUrl ?? envBase ?? "http://127.0.0.1:8000/mcp";
  const mcpUrl = base.endsWith("/mcp") ? base : `${base.replace(/\/$/, "")}/mcp`;
  const origin = new URL(mcpUrl).origin;
  const envHealth = process.env.PHAROS_HEALTH_URL;
  const healthUrl = runtime.healthUrl ?? envHealth ?? `${origin}/health`;
  const token = (
    process.env.PHAROS_HTTP_TOKEN ??
    process.env.LUMINO_HTTP_TOKEN ??
    ""
  ).trim();

  let configSource: PharosConnectionConfig["configSource"] = "environment";
  if (runtime.mcpUrl || runtime.healthUrl) {
    configSource = envBase || envHealth ? "mixed" : "runtime_override";
  }

  return { mcpUrl, token: token || undefined, healthUrl, configSource };
}

export type McpLastSuccess = {
  at: string;
  operation: string;
  latencyMs: number;
};

let lastMcpSuccess: McpLastSuccess | null = null;

export function recordMcpSuccess(operation: string, latencyMs: number): void {
  lastMcpSuccess = {
    at: new Date().toISOString(),
    operation,
    latencyMs,
  };
}

export function getLastMcpSuccess(): McpLastSuccess | null {
  return lastMcpSuccess;
}

export type McpSessionMeta = {
  transport: "streamable-http";
  protocolVersion: string | null;
  connectedAt: string | null;
  clientCached: boolean;
};

let sessionMeta: Omit<McpSessionMeta, "clientCached"> & { connectedAt: string | null } = {
  transport: "streamable-http",
  protocolVersion: null,
  connectedAt: null,
};

export function getMcpSessionMeta(): McpSessionMeta {
  return {
    ...sessionMeta,
    clientCached: client !== null,
  };
}

function mcpHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json, text/event-stream",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function probeHealth(healthUrl: string): Promise<{
  ok: boolean;
  status?: number;
  body?: unknown;
  error?: string;
}> {
  try {
    const res = await fetch(healthUrl, { signal: AbortSignal.timeout(5000) });
    let body: unknown;
    const text = await res.text();
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    return { ok: res.ok, status: res.status, body };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function probeMcpAuth(config: PharosConnectionConfig): Promise<{
  authenticated: boolean;
  status?: number;
  error?: string;
  latencyMs?: number;
}> {
  const start = performance.now();
  try {
    const res = await fetch(config.mcpUrl, {
      method: "POST",
      headers: {
        ...mcpHeaders(config.token),
        "Content-Type": "application/json",
      },
      body: "{}",
      signal: AbortSignal.timeout(8000),
    });
    return {
      authenticated: res.status !== 401,
      status: res.status,
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (e) {
    return {
      authenticated: false,
      error: e instanceof Error ? e.message : String(e),
      latencyMs: Math.round(performance.now() - start),
    };
  }
}

let client: McpClient | null = null;
let connectPromise: Promise<McpClient> | null = null;
let connectedWithToken: string | undefined;
let connectedWithUrl: string | undefined;

export async function getMcpClient(config: PharosConnectionConfig): Promise<McpClient> {
  if (
    client &&
    connectedWithToken === config.token &&
    connectedWithUrl === config.mcpUrl
  ) {
    return client;
  }
  if (client) resetMcpClient();

  if (connectPromise) return connectPromise;

  connectPromise = (async () => {
    const transport = new StreamableHTTPClientTransport(new URL(config.mcpUrl), {
      requestInit: { headers: mcpHeaders(config.token) },
    });
    const next = new McpClient(
      { name: "pharos-studio", version: "0.2.0" },
      { capabilities: {} },
    );
    await next.connect(transport);
    client = next;
    connectedWithToken = config.token;
    connectedWithUrl = config.mcpUrl;
    sessionMeta = {
      transport: "streamable-http",
      protocolVersion: transport.protocolVersion ?? null,
      connectedAt: new Date().toISOString(),
    };
    return next;
  })();

  try {
    return await connectPromise;
  } catch (e) {
    connectPromise = null;
    throw e;
  }
}

export function resetMcpClient(): void {
  client = null;
  connectPromise = null;
  connectedWithToken = undefined;
  connectedWithUrl = undefined;
  sessionMeta = {
    transport: "streamable-http",
    protocolVersion: null,
    connectedAt: null,
  };
}

export type McpToolDef = {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
};

export async function listMcpTools(c: McpClient): Promise<McpToolDef[]> {
  const start = performance.now();
  const result = await c.listTools();
  recordMcpSuccess("tools/list", Math.round(performance.now() - start));
  return result.tools as McpToolDef[];
}

/** Parse tool call result into JSON-friendly structure. */
export function normalizeToolResult(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const r = raw as {
    content?: Array<{ type: string; text?: string }>;
    structuredContent?: unknown;
    isError?: boolean;
  };
  if (r.structuredContent !== undefined) return unwrapPharosPayload(r.structuredContent);
  if (r.content?.length === 1 && r.content[0].type === "text" && r.content[0].text) {
    const t = r.content[0].text;
    try {
      return unwrapPharosPayload(JSON.parse(t));
    } catch {
      return { text: t, isError: r.isError };
    }
  }
  if (r.content) return r;
  return unwrapPharosPayload(raw);
}

export async function callMcpTool(
  c: McpClient,
  name: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  const start = performance.now();
  const raw = await c.callTool({ name, arguments: args });
  recordMcpSuccess(`tools/call:${name}`, Math.round(performance.now() - start));
  return normalizeToolResult(raw);
}
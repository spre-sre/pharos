import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { unwrapPharosPayload } from "./unwrap.js";

export type PharosConnectionConfig = {
  mcpUrl: string;
  token?: string;
  healthUrl: string;
};

export function resolveConfig(): PharosConnectionConfig {
  const base = process.env.PHAROS_MCP_URL ?? "http://127.0.0.1:8000/mcp";
  const mcpUrl = base.endsWith("/mcp") ? base : `${base.replace(/\/$/, "")}/mcp`;
  const origin = new URL(mcpUrl).origin;
  const healthUrl = process.env.PHAROS_HEALTH_URL ?? `${origin}/health`;
  const token = (
    process.env.PHAROS_HTTP_TOKEN ??
    process.env.LUMINO_HTTP_TOKEN ??
    ""
  ).trim();
  return { mcpUrl, token: token || undefined, healthUrl };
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
}> {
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
    };
  } catch (e) {
    return {
      authenticated: false,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

let client: McpClient | null = null;
let connectPromise: Promise<McpClient> | null = null;
let connectedWithToken: string | undefined;

export async function getMcpClient(config: PharosConnectionConfig): Promise<McpClient> {
  if (client && connectedWithToken === config.token) return client;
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
}

export type McpToolDef = {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
};

export async function listMcpTools(c: McpClient): Promise<McpToolDef[]> {
  const result = await c.listTools();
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
  const raw = await c.callTool({ name, arguments: args });
  return normalizeToolResult(raw);
}
import type { McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { callMcpTool } from "./mcp.js";
import { unwrapPharosPayload } from "./unwrap.js";

export type SourceRow = {
  name: string;
  adapter: string;
  capabilities: string[];
  state: string;
  connection?: string;
  ingest?: unknown;
};

export type ListSourcesPayload = {
  profile?: string;
  sources: SourceRow[];
  extensions?: Array<{ name: string; configured: string; state: string }>;
  extension_instances?: Record<string, Record<string, string>>;
};

export function parseListSources(raw: unknown): ListSourcesPayload {
  const v = unwrapPharosPayload(raw);
  if (v && typeof v === "object" && Array.isArray((v as ListSourcesPayload).sources)) {
    return v as ListSourcesPayload;
  }
  return { sources: [], extensions: [] };
}

export async function fetchListSources(client: McpClient): Promise<ListSourcesPayload> {
  return parseListSources(await callMcpTool(client, "list_sources", {}));
}

export function summarizeCapabilities(payload: ListSourcesPayload, sourceName: string) {
  const inst = payload.extension_instances?.[sourceName] ?? {};
  return {
    tekton: inst.tekton === "active",
    openshift: inst.openshift === "active",
    konflux: inst.konflux === "active",
    kubearchive: payload.sources.some(
      (s) => s.adapter === "kubearchive" && (s.state === "enabled" || s.state === "configured"),
    ),
    prometheus: payload.sources.some((s) => s.adapter === "prometheus"),
  };
}
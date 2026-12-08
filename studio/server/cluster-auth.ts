import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { CREDENTIALS_ROOT } from "./cluster-credentials.js";
import { callMcpTool, getMcpClient, resolveConfig } from "./mcp.js";

export type ClusterAuthCode =
  | "ok"
  | "authentication_failed"
  | "forbidden"
  | "tls_error"
  | "network_error"
  | "unknown_source"
  | "unreachable"
  | "mcp_error";

export type ClusterAuthResult = {
  authenticated: boolean;
  code: ClusterAuthCode;
  httpStatus?: number;
  message?: string;
  source: string;
  /** Pharos credential_origin from probe_cluster_auth */
  credentialOrigin?: string;
  /** True when credentials live under studio/.cluster-credentials (UI connect). */
  studioManaged: boolean;
};

export async function listStudioManagedClusterNames(): Promise<Set<string>> {
  const names = new Set<string>();
  try {
    const entries = await readdir(CREDENTIALS_ROOT, { withFileTypes: true });
    for (const ent of entries) {
      if (!ent.isDirectory() || ent.name.startsWith(".")) continue;
      try {
        await readFile(path.join(CREDENTIALS_ROOT, ent.name, "meta.json"), "utf8");
        names.add(ent.name);
      } catch {
        /* not a studio connect dir */
      }
    }
  } catch {
    /* missing cred root */
  }
  return names;
}

export function normalizeAuthProbe(
  source: string,
  raw: unknown,
  studioManaged: boolean,
): ClusterAuthResult {
  const fallback: ClusterAuthResult = {
    authenticated: false,
    code: "mcp_error",
    message: "Unexpected probe_cluster_auth response.",
    source,
    studioManaged,
  };
  if (!raw || typeof raw !== "object") return fallback;
  const o = raw as Record<string, unknown>;
  const code = String(o.code ?? "mcp_error") as ClusterAuthCode;
  const authenticated = Boolean(o.authenticated);
  return {
    authenticated,
    code: authenticated ? "ok" : code,
    httpStatus: typeof o.http_status === "number" ? o.http_status : undefined,
    message: typeof o.message === "string" ? o.message : undefined,
    source: typeof o.source === "string" ? o.source : source,
    credentialOrigin:
      typeof o.credential_origin === "string" ? o.credential_origin : undefined,
    studioManaged,
  };
}

export async function probeClusterAuth(source: string): Promise<ClusterAuthResult> {
  const studioNames = await listStudioManagedClusterNames();
  const studioManaged = source !== "" && studioNames.has(source);
  const c = await getMcpClient(resolveConfig());
  const raw = await callMcpTool(c, "probe_cluster_auth", { source });
  if (raw && typeof raw === "object" && "error" in raw && !("authenticated" in raw)) {
    return {
      authenticated: false,
      code: "mcp_error",
      message: String((raw as { error?: unknown }).error),
      source,
      studioManaged,
    };
  }
  return normalizeAuthProbe(source, raw, studioManaged);
}

export async function probeAllConnectedSources(
  kubernetesSources: Array<{ name: string; connection?: string }>,
): Promise<Record<string, ClusterAuthResult>> {
  const studioNames = await listStudioManagedClusterNames();
  const connected = kubernetesSources.filter((s) => s.connection === "connected");
  const out: Record<string, ClusterAuthResult> = {};
  for (const row of connected) {
    out[row.name] = await probeClusterAuth(row.name);
    out[row.name].studioManaged = studioNames.has(row.name);
  }
  return out;
}
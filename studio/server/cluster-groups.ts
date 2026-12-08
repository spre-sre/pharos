import { createHash } from "node:crypto";
import type { SourceRow } from "./sources.js";

export type ClusterConnectionStatus =
  | "authenticated"
  | "auth_required"
  | "disconnected"
  | "forbidden"
  | "tls_error"
  | "network_error"
  | "unknown";

export type ContextBinding = {
  /** Pharos kubernetes instance / list_sources name used for MCP routing */
  pharosSource: string;
  kubeContext: string;
  /** Default namespace on the context; not used to populate the project list */
  contextDefaultNamespace?: string;
  pharosConnection?: string;
};

export type ClusterGroup = {
  /** Stable id: hash of normalized server + user identity */
  id: string;
  displayName: string;
  server: string;
  serverNormalized: string;
  userIdentity: string;
  studioManaged: boolean;
  contexts: ContextBinding[];
  /** Active context name from kubeconfig when applicable */
  currentKubeContext?: string;
  /** Pharos source passed to every tool call for this cluster */
  routingSource: string;
  status: ClusterConnectionStatus;
  contextCount: number;
};

export type StudioClusterMeta = {
  name: string;
  displayName: string;
  server: string;
};

/** Normalize API server URL for deduplication (hostname lowercased; no IP/hostname merge). */
export function normalizeServerUrl(server: string): string {
  const trimmed = server.trim();
  try {
    const u = new URL(trimmed);
    u.protocol = u.protocol.toLowerCase();
    u.hostname = u.hostname.toLowerCase();
    if ((u.protocol === "https:" && u.port === "443") || (u.protocol === "http:" && u.port === "80")) {
      u.port = "";
    }
    u.pathname = u.pathname.replace(/\/+$/, "");
    u.hash = "";
    u.search = "";
    return u.toString();
  } catch {
    return trimmed.toLowerCase();
  }
}

export function clusterGroupId(serverNormalized: string, userIdentity: string): string {
  return createHash("sha256")
    .update(`${serverNormalized}\0${userIdentity}`)
    .digest("hex")
    .slice(0, 16);
}

export function friendlyClusterName(
  server: string,
  kubeClusterName: string,
  studioDisplayName?: string,
): string {
  if (studioDisplayName?.trim()) return studioDisplayName.trim();
  try {
    const host = new URL(server).hostname;
    const m = host.match(/^api\.(.+?)\.(?:iop|ocp|openshift)/i);
    if (m?.[1]) return m[1].replace(/\./g, " ");
    if (kubeClusterName && !kubeClusterName.startsWith("default/")) {
      return kubeClusterName.replace(/^api-/, "").replace(/:6443$/, "");
    }
    return host;
  } catch {
    return kubeClusterName || server;
  }
}

function pharosSourceForContext(
  contextName: string,
  currentContext: string | undefined,
  defaultK8sName: string,
): string {
  if (currentContext && contextName === currentContext) {
    return "";
  }
  return contextName;
}

function pickRoutingSource(
  bindings: ContextBinding[],
  k8sByName: Map<string, SourceRow>,
  defaultK8sName: string,
): string {
  const connected = bindings.filter((b) => {
    const key = b.pharosSource || defaultK8sName;
    return k8sByName.get(key)?.connection === "connected";
  });
  if (connected.length > 0) {
    const b = connected[0]!;
    return b.pharosSource;
  }
  const withCurrent = bindings.find((b) => b.pharosSource === "");
  if (withCurrent) return "";
  return bindings[0]?.pharosSource ?? "";
}

export type BuildGroupsInput = {
  kubeClusters: Array<{ name: string; server: string }>;
  kubeContexts: Array<{
    name: string;
    cluster: string;
    user: string;
    namespace?: string;
  }>;
  currentContext?: string;
  k8sSources: SourceRow[];
  defaultK8sName: string;
  studioClusters: StudioClusterMeta[];
};

export function buildClusterGroups(input: BuildGroupsInput): ClusterGroup[] {
  const clusterServer = new Map<string, string>();
  for (const c of input.kubeClusters) {
    if (c.server) clusterServer.set(c.name, c.server);
  }

  const k8sByName = new Map<string, SourceRow>();
  for (const s of input.k8sSources) {
    if (s.adapter === "kubernetes") k8sByName.set(s.name, s);
  }

  const groups = new Map<string, {
    server: string;
    serverNormalized: string;
    userIdentity: string;
    kubeClusterName: string;
    bindings: ContextBinding[];
    currentKubeContext?: string;
    studioManaged: boolean;
    studioDisplayName?: string;
  }>();

  for (const ctx of input.kubeContexts) {
    const server = clusterServer.get(ctx.cluster);
    if (!server) continue;
    const serverNormalized = normalizeServerUrl(server);
    const userIdentity = ctx.user;
    const gid = clusterGroupId(serverNormalized, userIdentity);

    const pharosSource = pharosSourceForContext(
      ctx.name,
      input.currentContext,
      input.defaultK8sName,
    );
    const pharosKey = pharosSource || input.defaultK8sName;
    const row = k8sByName.get(pharosKey) ?? k8sByName.get(ctx.name);
    const binding: ContextBinding = {
      pharosSource,
      kubeContext: ctx.name,
      contextDefaultNamespace: ctx.namespace,
      pharosConnection: row?.connection,
    };

    let g = groups.get(gid);
    if (!g) {
      g = {
        server,
        serverNormalized,
        userIdentity,
        kubeClusterName: ctx.cluster,
        bindings: [],
        studioManaged: false,
      };
      groups.set(gid, g);
    }
    g.bindings.push(binding);
    if (input.currentContext && ctx.name === input.currentContext) {
      g.currentKubeContext = ctx.name;
    }
  }

  for (const studio of input.studioClusters) {
    const serverNormalized = normalizeServerUrl(studio.server);
    const userIdentity = `studio:${studio.name}`;
    const gid = clusterGroupId(serverNormalized, userIdentity);
    const row = k8sByName.get(studio.name);
    const binding: ContextBinding = {
      pharosSource: studio.name,
      kubeContext: `studio:${studio.name}`,
      pharosConnection: row?.connection,
    };

    let g = groups.get(gid);
    if (!g) {
      g = {
        server: studio.server,
        serverNormalized,
        userIdentity,
        kubeClusterName: studio.name,
        bindings: [],
        studioManaged: true,
        studioDisplayName: studio.displayName,
      };
      groups.set(gid, g);
    } else {
      g.studioManaged = true;
      g.studioDisplayName = studio.displayName;
    }
    if (!g.bindings.some((b) => b.pharosSource === studio.name)) {
      g.bindings.push(binding);
    }
  }

  const result: ClusterGroup[] = [];
  for (const [gid, g] of groups) {
    const routingSource = pickRoutingSource(
      g.bindings,
      k8sByName,
      input.defaultK8sName,
    );
    result.push({
      id: gid,
      displayName: friendlyClusterName(g.server, g.kubeClusterName, g.studioDisplayName),
      server: g.server,
      serverNormalized: g.serverNormalized,
      userIdentity: g.userIdentity,
      studioManaged: g.studioManaged,
      contexts: g.bindings.sort((a, b) => a.kubeContext.localeCompare(b.kubeContext)),
      currentKubeContext: g.currentKubeContext,
      routingSource,
      status: "unknown",
      contextCount: g.bindings.length,
    });
  }

  return result.sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export function mapAuthToClusterStatus(
  authenticated: boolean,
  code: string | undefined,
): ClusterConnectionStatus {
  if (authenticated) return "authenticated";
  switch (code) {
    case "authentication_failed":
      return "auth_required";
    case "forbidden":
      return "forbidden";
    case "tls_error":
      return "tls_error";
    case "network_error":
      return "network_error";
    default:
      return "disconnected";
  }
}

export function findClusterById(
  clusters: ClusterGroup[],
  id: string | null | undefined,
): ClusterGroup | undefined {
  if (!id) return undefined;
  return clusters.find((c) => c.id === id);
}

export function resolveRoutingSourceForCluster(
  cluster: ClusterGroup | undefined,
): string | null {
  if (!cluster) return null;
  return cluster.routingSource;
}
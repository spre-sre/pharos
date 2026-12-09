import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { probeClusterAuth } from "./cluster-auth.js";
import {
  buildClusterGroups,
  findClusterById,
  mapAuthToClusterStatus,
  type ClusterGroup,
} from "./cluster-groups.js";
import { CREDENTIALS_ROOT } from "./cluster-credentials.js";
import { loadKubeconfigView } from "./kubeconfig-load.js";
import type { SourceRow } from "./sources.js";

export type ClusterInventoryPayload = {
  clusters: ClusterGroup[];
  pharosKubernetesSources: SourceRow[];
  defaultK8sName: string;
  currentKubeContext?: string;
  selectedClusterValid: boolean;
};

async function loadStudioClusterMeta(): Promise<
  Array<{ name: string; displayName: string; server: string }>
> {
  const out: Array<{ name: string; displayName: string; server: string }> = [];
  try {
    const entries = await readdir(CREDENTIALS_ROOT, { withFileTypes: true });
    for (const ent of entries) {
      if (!ent.isDirectory() || ent.name.startsWith(".")) continue;
      try {
        const meta = JSON.parse(
          await readFile(path.join(CREDENTIALS_ROOT, ent.name, "meta.json"), "utf8"),
        ) as { displayName?: string; server?: string };
        if (meta.server) {
          out.push({
            name: ent.name,
            displayName: meta.displayName ?? ent.name,
            server: meta.server,
          });
        }
      } catch {
        const configPath = path.join(CREDENTIALS_ROOT, ent.name, "config");
        try {
          const cfg = JSON.parse(await readFile(configPath, "utf8")) as {
            clusters?: Array<{ cluster?: { server?: string } }>;
          };
          const server = cfg.clusters?.[0]?.cluster?.server;
          if (server) {
            out.push({ name: ent.name, displayName: ent.name, server });
          }
        } catch {
          /* skip */
        }
      }
    }
  } catch {
    /* no cred root */
  }
  return out;
}

function defaultK8sSourceName(sources: SourceRow[]): string {
  const k8s = sources.filter((s) => s.adapter === "kubernetes");
  const named = k8s.find((s) => s.name === "kubernetes");
  return named?.name ?? k8s[0]?.name ?? "kubernetes";
}

export async function buildClusterInventory(
  k8sSources: SourceRow[],
  options?: { probeAuth?: boolean; selectedClusterId?: string },
): Promise<ClusterInventoryPayload> {
  const view = await loadKubeconfigView();
  const studioClusters = await loadStudioClusterMeta();
  const defaultK8sName = defaultK8sSourceName(k8sSources);

  const kubeClusters = (view.clusters ?? []).map((c) => ({
    name: c.name,
    server: c.cluster?.server ?? "",
  }));
  const kubeContexts = (view.contexts ?? []).map((c) => ({
    name: c.name,
    cluster: c.context.cluster,
    user: c.context.user,
    namespace: c.context.namespace,
  }));

  let clusters = buildClusterGroups({
    kubeClusters,
    kubeContexts,
    currentContext: view.currentContext,
    k8sSources,
    defaultK8sName,
    studioClusters,
  });

  if (options?.probeAuth !== false) {
    const PROBE_BUDGET = 24;
    const ordered = [...clusters].sort((a, b) => {
      if (a.id === options?.selectedClusterId) return -1;
      if (b.id === options?.selectedClusterId) return 1;
      if (a.studioManaged !== b.studioManaged) return a.studioManaged ? -1 : 1;
      if (a.currentKubeContext && !b.currentKubeContext) return -1;
      if (b.currentKubeContext && !a.currentKubeContext) return 1;
      return a.displayName.localeCompare(b.displayName);
    });
    const probeTargets = new Set(ordered.slice(0, PROBE_BUDGET).map((c) => c.id));
    if (options?.selectedClusterId) probeTargets.add(options.selectedClusterId);

    const statusById = new Map<string, ClusterGroup["status"]>();
    await Promise.all(
      [...probeTargets].map(async (id) => {
        const cluster = clusters.find((c) => c.id === id);
        if (!cluster) return;
        const auth = await probeClusterAuth(cluster.routingSource);
        statusById.set(
          id,
          mapAuthToClusterStatus(auth.authenticated, auth.code),
        );
      }),
    );

    clusters = clusters.map((cluster) => ({
      ...cluster,
      status: statusById.get(cluster.id) ?? "unknown",
    }));
  }

  const selected = findClusterById(clusters, options?.selectedClusterId);

  return {
    clusters,
    pharosKubernetesSources: k8sSources.filter((s) => s.adapter === "kubernetes"),
    defaultK8sName,
    currentKubeContext: view.currentContext,
    selectedClusterValid: Boolean(selected),
  };
}
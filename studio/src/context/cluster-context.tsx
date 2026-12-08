import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  callTool,
  fetchClusterInventory,
  fetchStatus,
  type ClusterAuthResult,
  type ClusterGroup,
  type ClusterInventoryPayload,
  type ListSourcesPayload,
  type SourceRow,
  type StudioStatus,
} from "@/lib/api";

type ClusterContextValue = {
  status: StudioStatus | null;
  inventory: ClusterInventoryPayload | null;
  sourcesPayload: ListSourcesPayload | null;
  statusError: string | null;
  refreshAll: () => Promise<void>;
  clusters: ClusterGroup[];
  /** Clusters that passed live probe_cluster_auth */
  authenticatedClusters: ClusterGroup[];
  k8sSources: SourceRow[];
  connectedClusters: SourceRow[];
  discoveredClusters: SourceRow[];
  selectedClusterId: string | null;
  selectedCluster: ClusterGroup | null;
  /** Pharos MCP source for tool calls ("" = default kube current context) */
  routingSource: string | null;
  selectCluster: (clusterId: string) => void;
  namespace: string;
  setNamespace: (ns: string) => void;
  namespaces: string[];
  namespacesLoading: boolean;
  namespacesError: string | null;
  loadNamespaces: () => Promise<void>;
  kubearchiveAvailable: boolean;
  mcpConnected: boolean;
  clusterAuth: ClusterAuthResult | null;
  clusterAuthLoading: boolean;
  clusterAuthenticated: boolean;
  clusterInvestigationReady: boolean;
  capabilitiesForSource: (name: string) => Record<string, boolean>;
  clearInvestigationState: () => void;
  revalidateClusterAuth: () => Promise<void>;
};

const ClusterContext = createContext<ClusterContextValue | null>(null);

const NS_KEY = "pharos-studio-namespace";
const CLUSTER_ID_KEY = "pharos-studio-cluster-id";

function statusFromCluster(cluster: ClusterGroup | null | undefined): ClusterAuthResult | null {
  if (!cluster) return null;
  return {
    authenticated: cluster.status === "authenticated",
    code: cluster.status === "authenticated" ? "ok" : cluster.status === "auth_required" ? "authentication_failed" : "mcp_error",
    source: cluster.routingSource,
    studioManaged: cluster.studioManaged,
    message:
      cluster.status === "authenticated"
        ? undefined
        : `Cluster ${cluster.displayName} is ${cluster.status.replace(/_/g, " ")}`,
  };
}

export function ClusterProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<StudioStatus | null>(null);
  const [inventory, setInventory] = useState<ClusterInventoryPayload | null>(null);
  const [sourcesPayload, setSourcesPayload] = useState<ListSourcesPayload | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(() =>
    sessionStorage.getItem(CLUSTER_ID_KEY),
  );
  const [namespace, setNamespaceState] = useState(
    () => sessionStorage.getItem(NS_KEY) ?? "",
  );
  const [namespaces, setNamespaces] = useState<string[]>([]);
  const [namespacesLoading, setNamespacesLoading] = useState(false);
  const [namespacesError, setNamespacesError] = useState<string | null>(null);
  const [clusterAuthLoading, setClusterAuthLoading] = useState(false);

  const selectedCluster = useMemo(
    () => inventory?.clusters.find((c) => c.id === selectedClusterId) ?? null,
    [inventory, selectedClusterId],
  );

  const routingSource = selectedCluster?.routingSource ?? null;

  const clusterAuth = useMemo(() => statusFromCluster(selectedCluster), [selectedCluster]);

  const clearInvestigationState = useCallback(() => {
    setNamespaces([]);
    setNamespacesError(null);
    setNamespaceState("");
    sessionStorage.removeItem(NS_KEY);
  }, []);

  const setNamespace = useCallback((ns: string) => {
    setNamespaceState(ns);
    if (ns) sessionStorage.setItem(NS_KEY, ns);
    else sessionStorage.removeItem(NS_KEY);
  }, []);

  const selectCluster = useCallback(
    (clusterId: string) => {
      setSelectedClusterId(clusterId);
      sessionStorage.setItem(CLUSTER_ID_KEY, clusterId);
      clearInvestigationState();
      setClusterAuthLoading(true);
    },
    [clearInvestigationState],
  );

  const refreshAll = useCallback(async () => {
    setStatusError(null);
    try {
      const st = await fetchStatus();
      setStatus(st);
      if (st.mcp.connected) {
        const inv = await fetchClusterInventory(selectedClusterId ?? undefined);
        setInventory(inv);
        setSourcesPayload({
          sources: inv.pharosKubernetesSources,
          extensions: st.mcp.sources?.extensions,
          extension_instances: st.mcp.sources?.extension_instances,
          profile: st.mcp.sources?.profile,
        });

        if (selectedClusterId && !inv.selectedClusterValid) {
          setSelectedClusterId(null);
          sessionStorage.removeItem(CLUSTER_ID_KEY);
          clearInvestigationState();
        }
      } else {
        setInventory(null);
        setSourcesPayload(null);
        clearInvestigationState();
      }
    } catch (e) {
      setStatusError(e instanceof Error ? e.message : String(e));
      setStatus(null);
      setInventory(null);
      setSourcesPayload(null);
    } finally {
      setClusterAuthLoading(false);
    }
  }, [clearInvestigationState, selectedClusterId]);

  const revalidateClusterAuth = useCallback(async () => {
    await refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    void refreshAll();
    const t = setInterval(() => void refreshAll(), 45_000);
    return () => clearInterval(t);
  }, [refreshAll]);

  const clusters = inventory?.clusters ?? [];
  const authenticatedClusters = useMemo(
    () => clusters.filter((c) => c.status === "authenticated"),
    [clusters],
  );

  const k8sSources = useMemo(
    () => inventory?.pharosKubernetesSources ?? [],
    [inventory],
  );

  const connectedClusters = useMemo(
    () => k8sSources.filter((s) => s.connection === "connected"),
    [k8sSources],
  );

  const discoveredClusters = useMemo(
    () => k8sSources.filter((s) => s.connection !== "connected"),
    [k8sSources],
  );

  const kubearchiveAvailable = useMemo(() => {
    return (
      sourcesPayload?.sources.some(
        (s) => s.adapter === "kubearchive" && s.state === "enabled",
      ) ?? false
    );
  }, [sourcesPayload]);

  const capabilitiesForSource = useCallback(
    (name: string) => {
      const inst = sourcesPayload?.extension_instances?.[name] ?? {};
      return {
        tekton: inst.tekton === "active",
        openshift: inst.openshift === "active",
        konflux: inst.konflux === "active",
        kubearchive: kubearchiveAvailable,
        prometheus: Boolean(sourcesPayload?.sources.some((s) => s.adapter === "prometheus")),
      };
    },
    [sourcesPayload, kubearchiveAvailable],
  );

  const loadNamespaces = useCallback(async () => {
    if (!status?.mcp.connected || !selectedCluster) return;
    if (selectedCluster.status !== "authenticated") {
      setNamespacesError(
        `Cannot load projects — ${selectedCluster.displayName} is not authenticated.`,
      );
      return;
    }

    setNamespacesLoading(true);
    setNamespacesError(null);
    try {
      const args: Record<string, unknown> = { skip_cache: true };
      if (routingSource) args.source = routingSource;
      const res = await callTool("list_namespaces", args);
      const data = res.result;
      if (res.error) {
        setNamespacesError(res.error);
        setNamespaces([]);
        return;
      }
      if (Array.isArray(data)) {
        setNamespaces(data);
        if (data.length === 0) {
          setNamespacesError("No namespaces returned from the cluster API.");
          setNamespace("");
        } else if (!namespace || !data.includes(namespace)) {
          setNamespace(data[0] ?? "");
        }
      } else if (data && typeof data === "object" && "code" in data) {
        const d = data as { error?: string; message?: string; code?: string };
        setNamespacesError(d.error ?? d.message ?? String(d.code));
        setNamespaces([]);
        if (d.code === "authentication_failed") {
          clearInvestigationState();
          void refreshAll();
        }
      } else if (data && typeof data === "object" && "error" in data) {
        setNamespacesError(String((data as { error: unknown }).error));
        setNamespaces([]);
      } else {
        setNamespaces([]);
        setNamespacesError("Unexpected list_namespaces response shape.");
      }
    } finally {
      setNamespacesLoading(false);
    }
  }, [
    clearInvestigationState,
    namespace,
    refreshAll,
    routingSource,
    selectedCluster,
    setNamespace,
    status?.mcp.connected,
  ]);

  useEffect(() => {
    if (selectedCluster?.status === "authenticated") void loadNamespaces();
    else if (selectedCluster) clearInvestigationState();
  }, [selectedCluster?.id, selectedCluster?.status, loadNamespaces, clearInvestigationState, selectedCluster]);

  const mcpConnected = Boolean(status?.mcp.connected);
  const clusterAuthenticated = Boolean(
    selectedCluster && selectedCluster.status === "authenticated",
  );
  const clusterInvestigationReady =
    mcpConnected && clusterAuthenticated && Boolean(namespace);

  const value: ClusterContextValue = {
    status,
    inventory,
    sourcesPayload,
    statusError,
    refreshAll,
    clusters,
    authenticatedClusters,
    k8sSources,
    connectedClusters,
    discoveredClusters,
    selectedClusterId,
    selectedCluster,
    routingSource,
    selectCluster,
    namespace,
    setNamespace,
    namespaces,
    namespacesLoading,
    namespacesError,
    loadNamespaces,
    kubearchiveAvailable,
    mcpConnected,
    clusterAuth,
    clusterAuthLoading,
    clusterAuthenticated,
    clusterInvestigationReady,
    capabilitiesForSource,
    clearInvestigationState,
    revalidateClusterAuth,
  };

  return <ClusterContext.Provider value={value}>{children}</ClusterContext.Provider>;
}

export function useCluster() {
  const ctx = useContext(ClusterContext);
  if (!ctx) throw new Error("useCluster outside ClusterProvider");
  return ctx;
}

/** @deprecated use routingSource + selectedClusterId */
export function useLegacySource(): string {
  const { routingSource, selectedClusterId } = useCluster();
  if (!selectedClusterId) return "";
  return routingSource ?? "";
}
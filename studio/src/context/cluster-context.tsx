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
  ALL_PROJECTS,
  isValidProjectSelection,
} from "@/lib/namespace-scope";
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
  /** unknown until a cluster is selected and sources are loaded */
  kubearchiveStatus: "unknown" | "enabled" | "disabled";
  mcpConnected: boolean;
  /** Session initialized and tools/list succeeded */
  mcpReady: boolean;
  /** Pharos /health succeeded (MCP may still fail) */
  mcpHealthOk: boolean;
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

  const applyDefaultProjectSelection = useCallback(
    (loaded: string[]) => {
      const stored = sessionStorage.getItem(NS_KEY);
      if (
        stored === ALL_PROJECTS ||
        (stored && stored !== ALL_PROJECTS && loaded.includes(stored))
      ) {
        setNamespaceState(stored);
        return;
      }
      setNamespaceState(ALL_PROJECTS);
      sessionStorage.setItem(NS_KEY, ALL_PROJECTS);
    },
    [],
  );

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
      const mcpUp = Boolean(st.mcp.ready ?? st.mcp.connected);
      if (mcpUp) {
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

  const kubearchiveStatus = useMemo((): "unknown" | "enabled" | "disabled" => {
    if (!selectedClusterId || !sourcesPayload) return "unknown";
    const ka = sourcesPayload.sources.find((s) => s.adapter === "kubearchive");
    if (!ka) return "disabled";
    return ka.state === "enabled" ? "enabled" : "disabled";
  }, [selectedClusterId, sourcesPayload]);

  const kubearchiveAvailable = kubearchiveStatus === "enabled";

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
    const mcpUp = Boolean(status?.mcp.ready ?? status?.mcp.connected);
    if (!mcpUp || !selectedCluster) return;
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
          setNamespaceState("");
          sessionStorage.removeItem(NS_KEY);
        } else {
          applyDefaultProjectSelection(data);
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
    applyDefaultProjectSelection,
    clearInvestigationState,
    refreshAll,
    routingSource,
    selectedCluster,
    status?.mcp.connected,
    status?.mcp.ready,
  ]);

  useEffect(() => {
    if (selectedCluster?.status === "authenticated") void loadNamespaces();
    else if (selectedCluster) clearInvestigationState();
  }, [selectedCluster?.id, selectedCluster?.status, loadNamespaces, clearInvestigationState, selectedCluster]);

  const mcpReady = Boolean(status?.mcp.ready ?? status?.mcp.connected);
  const mcpConnected = mcpReady;
  const mcpHealthOk = Boolean(status?.health.ok);
  const clusterAuthenticated = Boolean(
    selectedCluster && selectedCluster.status === "authenticated",
  );
  const clusterInvestigationReady =
    mcpReady &&
    clusterAuthenticated &&
    !namespacesLoading &&
    isValidProjectSelection(namespace, namespaces);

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
    kubearchiveStatus,
    mcpConnected,
    mcpReady,
    mcpHealthOk,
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
import { Loader2, Plus, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ConnectClusterDialog } from "@/components/connect-cluster-dialog";
import { Button } from "@/components/ui/button";
import { useCluster } from "@/context/cluster-context";
import { cn } from "@/lib/utils";

function Dot({ ok, warn }: { ok?: boolean; warn?: boolean }) {
  return (
    <span
      className={cn(
        "inline-block h-2 w-2 rounded-full",
        ok && "bg-emerald-500",
        warn && "bg-amber-500",
        !ok && !warn && "bg-red-500",
      )}
    />
  );
}

function clusterStatusShort(status: string | undefined): string {
  switch (status) {
    case "authenticated":
      return "ok";
    case "auth_required":
      return "auth required";
    case "forbidden":
      return "forbidden";
    case "tls_error":
      return "TLS error";
    case "network_error":
      return "network";
    default:
      return "disconnected";
  }
}

export function TopBar() {
  const [connectOpen, setConnectOpen] = useState(false);
  const {
    status,
    refreshAll,
    revalidateClusterAuth,
    authenticatedClusters,
    clusters,
    selectedClusterId,
    selectedCluster,
    selectCluster,
    namespace,
    setNamespace,
    namespaces,
    namespacesLoading,
    namespacesError,
    loadNamespaces,
    kubearchiveAvailable,
    mcpConnected,
    clusterAuthenticated,
    clusterAuthLoading,
    clusterAuth,
  } = useCluster();

  return (
    <>
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--color-border)] bg-[var(--color-card)] px-4 py-2 text-sm">
        <div className="flex items-center gap-2 font-medium" title="Pharos MCP transport">
          <Dot ok={mcpConnected} warn={!mcpConnected && Boolean(status?.health.ok)} />
          MCP {mcpConnected ? "connected" : "disconnected"}
        </div>

        <div className="flex items-center gap-2 font-medium" title={clusterAuth?.message}>
          <Dot ok={clusterAuthenticated} warn={mcpConnected && clusterAuthLoading} />
          Cluster{" "}
          {selectedCluster
            ? clusterStatusShort(selectedCluster.status)
            : mcpConnected
              ? "none selected"
              : "—"}
        </div>

        <Button size="sm" variant="default" onClick={() => setConnectOpen(true)}>
          <Plus className="mr-1 h-3 w-3" /> Connect cluster
        </Button>

        <div className="flex items-center gap-2">
          <label className="text-[var(--color-muted-foreground)]">Cluster</label>
          <select
            className="max-w-[16rem] rounded border border-[var(--color-border)] bg-transparent px-2 py-1 text-xs"
            value={selectedClusterId ?? ""}
            disabled={!mcpConnected}
            onChange={(e) => {
              const id = e.target.value;
              if (id) selectCluster(id);
            }}
          >
            <option value="">Select cluster…</option>
            {authenticatedClusters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName}
                {c.studioManaged ? " (Studio)" : ""}
                {c.contextCount > 1 ? ` · ${c.contextCount} ctx` : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="flex min-w-[12rem] flex-1 items-center gap-2">
          <label className="text-[var(--color-muted-foreground)]">Project</label>
          <select
            className="min-w-0 flex-1 rounded border border-[var(--color-border)] bg-transparent px-2 py-1 text-xs"
            value={namespace}
            onChange={(e) => setNamespace(e.target.value)}
            disabled={!clusterAuthenticated || namespacesLoading}
          >
            {!namespace && namespaces.length === 0 ? (
              <option value="">No project selected</option>
            ) : null}
            {namespaces.map((ns) => (
              <option key={ns} value={ns}>
                {ns}
              </option>
            ))}
          </select>
          {namespacesLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => void loadNamespaces()}
            title="Reload projects from cluster API"
            disabled={!clusterAuthenticated}
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>

        <span className="hidden text-xs text-[var(--color-muted-foreground)] lg:inline">
          {clusters.length} cluster(s) · Archive: {kubearchiveAvailable ? "yes" : "no"}
        </span>

        <Button variant="outline" size="sm" asChild>
          <Link to="/clusters">Clusters</Link>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            void refreshAll();
            void revalidateClusterAuth();
          }}
        >
          Refresh
        </Button>
      </header>
      {namespacesError ? (
        <p className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-1 text-xs text-amber-800 dark:text-amber-200">
          {namespacesError}
        </p>
      ) : null}
      {mcpConnected && authenticatedClusters.length === 0 ? (
        <p className="border-b border-amber-500/40 bg-amber-500/10 px-4 py-1 text-xs text-amber-900 dark:text-amber-100">
          No authenticated clusters. Use <strong>Connect cluster</strong> or restore kubeconfig credentials
          (oc login). Discovered kubeconfig contexts are grouped on the Clusters page.
        </p>
      ) : null}
      <ConnectClusterDialog open={connectOpen} onClose={() => setConnectOpen(false)} />
    </>
  );
}
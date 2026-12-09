import { Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ClusterSelector, ProjectSelector } from "@/components/cluster-project-selectors";
import { ConnectClusterDialog } from "@/components/connect-cluster-dialog";
import { McpConnectionPanel } from "@/components/mcp-connection-panel";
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
  const [mcpPanelOpen, setMcpPanelOpen] = useState(false);
  const {
    status,
    refreshAll,
    revalidateClusterAuth,
    authenticatedClusters,
    clusters,
    selectedCluster,
    namespacesError,
    kubearchiveStatus,
    mcpReady,
    mcpHealthOk,
    clusterAuthenticated,
    clusterAuthLoading,
    clusterAuth,
  } = useCluster();

  return (
    <>
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--color-border)] bg-[var(--color-card)] px-4 py-2 text-sm">
        <button
          type="button"
          className="flex items-center gap-2 rounded px-1 font-medium hover:bg-[var(--color-accent)]"
          title="Click for MCP connection details"
          onClick={() => setMcpPanelOpen(true)}
        >
          <Dot ok={mcpReady} warn={!mcpReady && mcpHealthOk} />
          MCP {mcpReady ? "ready" : mcpHealthOk ? "degraded" : "unreachable"}
          {status?.mcp.toolCount != null ? (
            <span className="text-xs font-normal text-[var(--color-muted-foreground)]">
              · {status.mcp.toolCount} tools
            </span>
          ) : null}
        </button>

        <div className="flex items-center gap-2 font-medium" title={clusterAuth?.message}>
          <Dot ok={clusterAuthenticated} warn={mcpReady && clusterAuthLoading} />
          Cluster{" "}
          {selectedCluster
            ? clusterStatusShort(selectedCluster.status)
            : mcpReady
              ? "none selected"
              : "—"}
        </div>

        <div
          className="hidden items-center gap-2 text-xs text-[var(--color-muted-foreground)] md:flex"
          title="Authenticated clusters vs discovered groups from kubeconfig"
        >
          <Dot ok={authenticatedClusters.length > 0} warn={mcpReady && authenticatedClusters.length === 0} />
          {authenticatedClusters.length} auth · {clusters.length} discovered
        </div>

        <Button size="sm" variant="default" onClick={() => setConnectOpen(true)}>
          <Plus className="mr-1 h-3 w-3" /> Connect cluster
        </Button>

        <div className="flex items-center gap-2">
          <span className="text-[var(--color-muted-foreground)]">Cluster</span>
          <ClusterSelector />
        </div>

        <div className="flex min-w-[12rem] flex-1 items-center gap-2">
          <span className="shrink-0 text-[var(--color-muted-foreground)]">Project</span>
          <ProjectSelector />
        </div>

        <span className="hidden text-xs text-[var(--color-muted-foreground)] lg:inline" title="KubeArchive — checked after you select a cluster">
          Archive:{" "}
          {kubearchiveStatus === "unknown"
            ? "—"
            : kubearchiveStatus === "enabled"
              ? "yes"
              : "no"}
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
      {mcpReady && authenticatedClusters.length === 0 ? (
        <p className="border-b border-amber-500/40 bg-amber-500/10 px-4 py-1 text-xs text-amber-900 dark:text-amber-100">
          No authenticated clusters. Use <strong>Connect cluster</strong> or restore kubeconfig credentials
          (oc login). Discovered kubeconfig contexts are grouped on the Clusters page.
        </p>
      ) : null}
      <ConnectClusterDialog open={connectOpen} onClose={() => setConnectOpen(false)} />
      <McpConnectionPanel
        open={mcpPanelOpen}
        onClose={() => setMcpPanelOpen(false)}
        onUpdated={() => void refreshAll()}
      />
    </>
  );
}
import { useState } from "react";
import { ConnectClusterDialog } from "@/components/connect-cluster-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCluster } from "@/context/cluster-context";
import { disconnectClusterApi } from "@/lib/api";
import type { ClusterGroup } from "@/lib/api";

function statusLabel(c: ClusterGroup): string {
  return c.status.replace(/_/g, " ");
}

export function ClustersPage() {
  const {
    clusters,
    authenticatedClusters,
    selectedClusterId,
    selectCluster,
    refreshAll,
    capabilitiesForSource,
    kubearchiveStatus,
    loadNamespaces,
  } = useCluster();
  const [dialog, setDialog] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const disconnect = async (pharosSource: string) => {
    setBusy(pharosSource);
    try {
      await disconnectClusterApi(pharosSource);
      await refreshAll();
    } finally {
      setBusy(null);
    }
  };

  const renderCluster = (c: ClusterGroup, primary: boolean) => {
    const capName = c.routingSource || "kubernetes";
    const cap = capabilitiesForSource(capName);
    const canInvestigate = c.status === "authenticated";

    return (
      <div
        key={c.id}
        className="rounded-md border border-[var(--color-border)] p-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="font-medium">{c.displayName}</p>
            <p className="truncate font-mono text-xs text-[var(--color-muted-foreground)]">
              {c.server}
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
              Status: <span className="capitalize">{statusLabel(c)}</span>
              {" · "}
              {c.contextCount} kubeconfig context{c.contextCount === 1 ? "" : "s"}
              {c.studioManaged ? " · Studio credentials" : ""}
              {c.currentKubeContext ? " · active ctx in kubeconfig" : ""}
            </p>
            {primary && canInvestigate ? (
              <p className="mt-1 text-xs">
                Tekton {cap.tekton ? "✓" : "—"} · OpenShift {cap.openshift ? "✓" : "—"} ·
                KubeArchive{" "}
                {selectedClusterId === c.id
                  ? kubearchiveStatus === "unknown"
                    ? "…"
                    : kubearchiveStatus === "enabled"
                      ? "✓"
                      : "off"
                  : "—"}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {canInvestigate ? (
              <Button
                size="sm"
                variant={selectedClusterId === c.id ? "default" : "outline"}
                onClick={() => {
                  selectCluster(c.id);
                  void loadNamespaces();
                }}
              >
                {selectedClusterId === c.id ? "Active" : "Use for investigation"}
              </Button>
            ) : (
              <Button size="sm" variant="outline" disabled>
                Not authenticated
              </Button>
            )}
            {c.studioManaged && c.routingSource ? (
              <Button
                size="sm"
                variant="outline"
                disabled={busy === c.routingSource}
                onClick={() => void disconnect(c.routingSource)}
              >
                Disconnect
              </Button>
            ) : null}
            {c.contextCount > 1 ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setExpanded(expanded === c.id ? null : c.id)}
              >
                {expanded === c.id ? "Hide" : "Show"} contexts
              </Button>
            ) : null}
          </div>
        </div>
        {expanded === c.id ? (
          <ul className="mt-2 max-h-40 overflow-auto border-t border-[var(--color-border)] pt-2 font-mono text-xs text-[var(--color-muted-foreground)]">
            {c.contexts.map((ctx) => (
              <li key={ctx.kubeContext} className="py-0.5">
                {ctx.kubeContext}
                {ctx.contextDefaultNamespace ? (
                  <span className="opacity-70"> (default ns: {ctx.contextDefaultNamespace})</span>
                ) : null}
                <span className="opacity-60"> → Pharos source: {ctx.pharosSource || "default"}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  };

  const discovered = clusters.filter((c) => c.status !== "authenticated");

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Clusters</h1>
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Clusters are grouped by API server and user identity. Individual kubeconfig contexts
            (e.g. <code className="text-xs">team--pipeline/…</code>) are not separate clusters.
            Projects are loaded from the cluster API, not from context names.
          </p>
        </div>
        <Button onClick={() => setDialog(true)}>Connect cluster</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Authenticated</CardTitle>
          <CardDescription>Selectable for live investigations ({authenticatedClusters.length})</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {authenticatedClusters.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">
              Connect a cluster or run oc login, then refresh.
            </p>
          ) : (
            authenticatedClusters.map((c) => renderCluster(c, true))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Discovered / not authenticated</CardTitle>
          <CardDescription>
            Kubeconfig contexts grouped by cluster ({discovered.length})
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {discovered.length === 0 ? (
            <p className="text-sm text-[var(--color-muted-foreground)]">None</p>
          ) : (
            discovered.map((c) => renderCluster(c, false))
          )}
        </CardContent>
      </Card>

      <ConnectClusterDialog open={dialog} onClose={() => setDialog(false)} />
    </div>
  );
}
import { Link } from "react-router-dom";
import { useState } from "react";
import { ConnectClusterDialog } from "@/components/connect-cluster-dialog";
import { JsonView } from "@/components/json-view";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCluster } from "@/context/cluster-context";

const ACTIONS = [
  {
    title: "Investigate a Failed Pipeline",
    desc: "Select a namespace and failed PipelineRun, run Tekton and RCA tools.",
    to: "/pipelines",
  },
  {
    title: "Analyze Logs",
    desc: "Use log summarization and streaming tools on pods or pipelines.",
    to: "/playground?category=logs",
  },
  {
    title: "Investigate Cluster Health",
    desc: "Namespace overviews, constraints, and topology helpers.",
    to: "/explorer",
  },
  {
    title: "Analyze Events",
    desc: "Smart namespace event retrieval and progressive analysis.",
    to: "/playground?category=events",
  },
  {
    title: "Resource Forecasting",
    desc: "Bottleneck forecasting and what-if simulation (read-only).",
    to: "/playground?category=predict",
  },
  {
    title: "Certificate Health",
    desc: "Cluster certificate checks and TLS investigations.",
    to: "/playground?category=security",
  },
  {
    title: "MCP Tool Playground",
    desc: "Execute any Pharos tool with full schema and raw JSON.",
    to: "/playground",
  },
];

export function OverviewPage() {
  const {
    mcpConnected,
    clusterAuthenticated,
    clusterInvestigationReady,
    clusterAuth,
    status,
    refreshAll,
    revalidateClusterAuth,
    authenticatedClusters,
    selectedCluster,
    namespace,
    kubearchiveAvailable,
    namespacesError,
  } = useCluster();
  const [connectOpen, setConnectOpen] = useState(false);
  const [advanced, setAdvanced] = useState(false);

  return (
    <div className="w-full space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Pharos Studio</h1>
          <p className="mt-1 max-w-2xl text-[var(--color-muted-foreground)]">
            Investigate OpenShift and Tekton using Pharos MCP — read-only analysis, logs, events,
            and root cause tools.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setConnectOpen(true)}>
            Connect cluster
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              void refreshAll();
              void revalidateClusterAuth();
            }}
          >
            Refresh
          </Button>
        </div>
      </div>

      {!mcpConnected ? (
        <Card className="border-amber-500/50">
          <CardHeader>
            <CardTitle>MCP not connected</CardTitle>
            <CardDescription>
              Run <code className="text-xs">./scripts/run-pharos-studio.sh</code> then refresh.
              {status?.mcp.error ? ` ${status.mcp.error}` : ""}
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <p className="text-sm text-[var(--color-muted-foreground)]">
          <span className="text-emerald-700 dark:text-emerald-400">MCP connected</span>
          {" · "}
          {status?.mcp.toolCount ?? "—"} tools
          {" · "}
          {clusterAuthenticated ? (
            <>
              Cluster authenticated
              {clusterAuth?.studioManaged ? " (Studio)" : " (kubeconfig)"}
              {" · "}
              {authenticatedClusters.length} authenticated cluster(s)
              {selectedCluster ? ` · ${selectedCluster.displayName}` : ""}
              {" · "}
              Project:{" "}
              <span className="font-mono">{namespace || "none selected"}</span>
            </>
          ) : (
            <>
              <span className="text-amber-800 dark:text-amber-200">Cluster authentication required</span>
              {" — use Connect cluster"}
            </>
          )}
          {!kubearchiveAvailable ? " · KubeArchive off" : ""}
        </p>
      )}

      {mcpConnected && !clusterInvestigationReady ? (
        <Card className="border-amber-500/40">
          <CardHeader>
            <CardTitle className="text-base">Investigations paused</CardTitle>
            <CardDescription>
              Select a cluster and project after authenticating. Namespace-scoped tools stay disabled
              until probe_cluster_auth succeeds.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      {namespacesError ? (
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          {namespacesError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {ACTIONS.map((a) => (
          <Link key={a.title} to={a.to} className="block h-full">
            <Card className="h-full transition-colors hover:bg-[var(--color-accent)]">
              <CardHeader>
                <CardTitle className="text-base">{a.title}</CardTitle>
                <CardDescription>{a.desc}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader>
          <Button variant="ghost" size="sm" className="w-fit" onClick={() => setAdvanced((s) => !s)}>
            {advanced ? "Hide" : "Show"} advanced diagnostics
          </Button>
        </CardHeader>
        {advanced && status ? (
          <CardContent>
            <JsonView value={status} />
          </CardContent>
        ) : null}
      </Card>

      <ConnectClusterDialog open={connectOpen} onClose={() => setConnectOpen(false)} />
    </div>
  );
}
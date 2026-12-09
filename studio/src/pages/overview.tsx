import { Link } from "react-router-dom";
import { InvestigationGuideCard } from "@/components/investigation-guide";
import { getGuide } from "@/lib/investigation-guides";
import { projectDisplayLabel } from "@/lib/namespace-scope";
import { useState } from "react";
import { ConnectClusterDialog } from "@/components/connect-cluster-dialog";
import { JsonView } from "@/components/json-view";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCluster } from "@/context/cluster-context";

const ACTIONS = [
  {
    title: "Pipeline Investigation",
    desc: "Failed PipelineRuns, TaskRuns, logs, and analyze_failed_pipeline RCA.",
    to: "/pipelines",
  },
  {
    title: "Log Analysis",
    desc: "Guided pod and pipeline log tools with readable output.",
    to: "/investigate/logs",
  },
  {
    title: "Resource Explorer",
    desc: "Pods, deployments, Tekton resources, and events in the current project.",
    to: "/explorer",
  },
  {
    title: "Event Analysis",
    desc: "Namespace events and progressive event tools.",
    to: "/investigate/events",
  },
  {
    title: "Cluster Health",
    desc: "Namespace overview, constraints, and health helpers.",
    to: "/investigate/health",
  },
  {
    title: "Predictive Analytics",
    desc: "Forecasting and what-if tools where enabled by Pharos.",
    to: "/investigate/predict",
  },
  {
    title: "Certificate Health",
    desc: "TLS and cluster certificate investigations.",
    to: "/investigate/certificates",
  },
  {
    title: "MCP Playground",
    desc: "All MCP tools, schemas, and developer view for reproduction.",
    to: "/playground",
  },
];

export function OverviewPage() {
  const {
    mcpReady,
    mcpHealthOk,
    clusterAuthenticated,
    clusterInvestigationReady,
    clusterAuth,
    status,
    refreshAll,
    revalidateClusterAuth,
    authenticatedClusters,
    selectedCluster,
    namespace,
    kubearchiveStatus,
    namespacesError,
  } = useCluster();
  const [connectOpen, setConnectOpen] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const workspaceGuide = getGuide("overview");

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

      {!mcpReady ? (
        <Card className="border-amber-500/50">
          <CardHeader>
            <CardTitle>{mcpHealthOk ? "MCP not ready" : "Pharos unreachable"}</CardTitle>
            <CardDescription>
              {mcpHealthOk
                ? "Health check passed but MCP session or tools/list failed. Open MCP status in the top bar for details."
                : "Run ./scripts/run-pharos-studio.sh or check Settings → MCP server configuration."}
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
              <span className="font-mono">
                {namespace ? projectDisplayLabel(namespace) : "loading…"}
              </span>
            </>
          ) : (
            <>
              <span className="text-amber-800 dark:text-amber-200">Cluster authentication required</span>
              {" — use Connect cluster"}
            </>
          )}
          {kubearchiveStatus === "unknown"
            ? " · KubeArchive unknown"
            : kubearchiveStatus === "disabled"
              ? " · KubeArchive off"
              : " · KubeArchive on"}
        </p>
      )}

      {mcpReady && !clusterInvestigationReady ? (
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

      <InvestigationGuideCard guide={workspaceGuide} />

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
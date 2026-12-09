import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCluster } from "@/context/cluster-context";

type Props = {
  requireProject?: boolean;
  children?: React.ReactNode;
};

export function InvestigationOnboarding({ requireProject = true, children }: Props) {
  const {
    mcpReady,
    mcpHealthOk,
    authenticatedClusters,
    selectedCluster,
    clusterInvestigationReady,
    namespacesError,
    status,
  } = useCluster();

  if (!mcpReady) {
    return (
      <Card className="border-amber-500/40">
        <CardHeader>
          <CardTitle>Connect to Pharos MCP first</CardTitle>
          <CardDescription>
            {mcpHealthOk
              ? "Pharos health check passed but MCP tools are not ready. Click MCP status in the top bar → Test MCP connection."
              : "Start Pharos and Studio with ./scripts/run-pharos-studio.sh"}
            {status?.mcp.error ? ` (${status.mcp.error})` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to="/diagnostics">Open diagnostics</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link to="/settings">MCP settings</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (authenticatedClusters.length === 0) {
    return (
      <Card className="border-amber-500/40">
        <CardHeader>
          <CardTitle>Authenticate a cluster</CardTitle>
          <CardDescription>
            MCP is ready ({status?.mcp.toolCount ?? 0} tools). Discovered kubeconfig contexts are not
            the same as authenticated clusters — connect with <strong>Connect cluster</strong> or
            restore <code className="text-xs">oc login</code>, then pick a cluster on the Clusters
            page.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button size="sm" asChild>
            <Link to="/clusters">Go to Clusters</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!selectedCluster) {
    return (
      <Card className="border-amber-500/40">
        <CardHeader>
          <CardTitle>Select a cluster</CardTitle>
          <CardDescription>
            You have {authenticatedClusters.length} authenticated cluster
            {authenticatedClusters.length === 1 ? "" : "s"}. Choose one from the top bar to route
            Pharos <code className="text-xs">source</code> parameters correctly.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (requireProject && !clusterInvestigationReady) {
    return (
      <Card className="border-amber-500/40">
        <CardHeader>
          <CardTitle>Load projects</CardTitle>
          <CardDescription>
            Cluster <strong>{selectedCluster.displayName}</strong> is authenticated. Wait for{" "}
            <code className="text-xs">list_namespaces</code> to finish — <strong>All Projects</strong>{" "}
            is selected by default, or pick a single namespace from the searchable Project control.
            {namespacesError ? ` ${namespacesError}` : ""}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return <>{children}</>;
}
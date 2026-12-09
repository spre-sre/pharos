import { useCallback, useEffect, useState } from "react";
import { McpConnectionPanel } from "@/components/mcp-connection-panel";
import { InvestigationGuideCard } from "@/components/investigation-guide";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCluster } from "@/context/cluster-context";
import { fetchStatus, testMcpConnection, type McpConnectionTestResult, type StudioStatus } from "@/lib/api";
import { getGuide } from "@/lib/investigation-guides";
import { projectDisplayLabel } from "@/lib/namespace-scope";
import { JsonView } from "@/components/json-view";

export function DiagnosticsPage() {
  const { refreshAll, mcpReady, mcpHealthOk, authenticatedClusters, clusters, selectedCluster, namespace, kubearchiveStatus } =
    useCluster();
  const [status, setStatus] = useState<StudioStatus | null>(null);
  const [testResult, setTestResult] = useState<McpConnectionTestResult | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [testing, setTesting] = useState(false);

  const refresh = useCallback(async () => {
    setStatus(await fetchStatus());
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const runTest = async () => {
    setTesting(true);
    try {
      setTestResult(await testMcpConnection({ resetSession: false }));
      await refresh();
      await refreshAll();
    } finally {
      setTesting(false);
    }
  };

  const guide = getGuide("overview");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Diagnostics</h1>
        <p className="text-sm text-[var(--color-muted-foreground)]">
          Verify Studio → Pharos MCP → cluster layers. All checks use live API calls.
        </p>
      </div>

      <InvestigationGuideCard
        guide={{
          ...guide,
          title: "Connection diagnostics",
          problem: "Confirm MCP and cluster context before investigations.",
        }}
      />

      <Card>
        <CardHeader>
          <CardTitle>Current layers</CardTitle>
          <CardDescription>Distinct states — MCP ready does not imply an authenticated cluster.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            <strong>Studio API</strong> — responding (you are viewing this page).
          </p>
          <p>
            <strong>Pharos health</strong> — {mcpHealthOk ? "OK" : "failed or unreachable"}
          </p>
          <p>
            <strong>MCP tools</strong> — {mcpReady ? `ready (${status?.mcp.toolCount ?? "?"} tools)` : status?.mcp.error ?? "not ready"}
          </p>
          <p>
            <strong>Authenticated clusters</strong> — {authenticatedClusters.length} (of {clusters.length}{" "}
            discovered groups)
          </p>
          <p>
            <strong>Selected cluster</strong> — {selectedCluster?.displayName ?? "none"}
          </p>
          <p>
            <strong>Selected project</strong> —{" "}
            {namespace ? projectDisplayLabel(namespace) : "none"}
          </p>
          <p>
            <strong>KubeArchive</strong> —{" "}
            {kubearchiveStatus === "unknown"
              ? "unknown (select a cluster to check)"
              : kubearchiveStatus === "enabled"
                ? "enabled for this Pharos profile"
                : "not available"}
          </p>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => void runTest()} disabled={testing}>
          {testing ? "Testing…" : "Test MCP connection"}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setPanelOpen(true)}>
          MCP connection details
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void refresh()}>
          Refresh status
        </Button>
      </div>

      {testResult ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Last MCP test</CardTitle>
            <CardDescription>
              {testResult.ok ? "Passed" : `Failed at ${testResult.failedLayer}`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <JsonView value={testResult} />
          </CardContent>
        </Card>
      ) : null}

      {status ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Raw /api/status</CardTitle>
          </CardHeader>
          <CardContent>
            <JsonView value={status} />
          </CardContent>
        </Card>
      ) : null}

      <McpConnectionPanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        onUpdated={() => void refreshAll()}
      />
    </div>
  );
}
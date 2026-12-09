import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { InvestigationGuideCard } from "@/components/investigation-guide";
import { InvestigationOnboarding } from "@/components/investigation-onboarding";
import { PipelineLogsPanel } from "@/components/pipeline-logs-panel";
import { PipelineStatusPanel } from "@/components/pipeline-status-panel";
import { RcaInvestigationReport } from "@/components/rca-investigation-report";
import { ResourceTable } from "@/components/resource-table";
import { SplitPanel } from "@/components/split-panel";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCluster } from "@/context/cluster-context";
import { callTool } from "@/lib/api";
import { mcpSourceArg } from "@/lib/mcp-source";
import { summarizeTaskRuns } from "@/lib/pipeline-investigation";
import { asArray, pipelineStatusBucket } from "@/lib/mcp-result";
import { getGuide } from "@/lib/investigation-guides";
import {
  flattenRecentPipelineRuns,
  isAllProjects,
  namespaceToolMode,
  projectDisplayLabel,
} from "@/lib/namespace-scope";

type PrRow = {
  name?: string;
  namespace?: string;
  status?: string;
  pipeline?: string;
  started_at?: string;
  completed_at?: string;
  duration?: string;
  error?: string;
};

type TrRow = {
  name?: string;
  status?: string;
  task?: string;
  pipeline_run?: string;
  started_at?: string;
  duration?: string;
};

type Filter = "all" | "running" | "succeeded" | "failed";

export function PipelinesPage() {
  const {
    clusterInvestigationReady,
    namespace,
    selectedClusterId,
    routingSource,
    kubearchiveStatus,
  } = useCluster();
  const guide = getGuide("pipelines");
  const [filter, setFilter] = useState<Filter>("all");
  const [pipelineRuns, setPipelineRuns] = useState<PrRow[]>([]);
  const [selectedPr, setSelectedPr] = useState<string | null>(null);
  const [selectedPrNamespace, setSelectedPrNamespace] = useState<string | null>(null);
  const [taskRuns, setTaskRuns] = useState<TrRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusDetail, setStatusDetail] = useState<unknown>(null);
  const [logs, setLogs] = useState<unknown>(null);
  const [rca, setRca] = useState<unknown>(null);
  const [rcaLoading, setRcaLoading] = useState(false);

  const srcArg = useMemo(
    () => mcpSourceArg(selectedClusterId, routingSource),
    [selectedClusterId, routingSource],
  );

  const allProjects = isAllProjects(namespace);

  const loadPipelineRuns = useCallback(async () => {
    if (!clusterInvestigationReady) return;
    setLoading(true);
    setError(null);
    try {
      if (allProjects) {
        const res = await callTool("list_recent_pipeline_runs", { limit: 100, ...srcArg });
        if (res.error) {
          setError(res.error);
          return;
        }
        setPipelineRuns(flattenRecentPipelineRuns(res.result) as PrRow[]);
        return;
      }
      const res = await callTool("list_pipelineruns", {
        namespace,
        limit: 200,
        ...srcArg,
      });
      if (res.error) {
        setError(res.error);
        return;
      }
      setPipelineRuns(asArray<PrRow>(res.result));
    } finally {
      setLoading(false);
    }
  }, [allProjects, clusterInvestigationReady, namespace, srcArg]);

  useEffect(() => {
    void loadPipelineRuns();
  }, [loadPipelineRuns]);

  const filtered = useMemo(() => {
    if (filter === "all") return pipelineRuns;
    return pipelineRuns.filter((r) => pipelineStatusBucket(r.status) === filter);
  }, [pipelineRuns, filter]);

  const taskSummary = useMemo(() => summarizeTaskRuns(taskRuns), [taskRuns]);

  const selectPipelineRun = async (name: string, prNamespace?: string) => {
    const ns = prNamespace ?? (allProjects ? "" : namespace);
    const needNs = namespaceToolMode(ns || namespace, "list_taskruns");
    if (!needNs.ok || !needNs.namespace) {
      setError(needNs.ok ? "Select a specific project for PipelineRun details." : needNs.message);
      return;
    }
    const activeNs = needNs.namespace;
    setSelectedPr(name);
    setSelectedPrNamespace(activeNs);
    setTaskRuns([]);
    setStatusDetail(null);
    setLogs(null);
    setRca(null);

    const tr = await callTool("list_taskruns", {
      namespace: activeNs,
      pipeline_run: name,
      ...srcArg,
    });
    if (!tr.error) setTaskRuns(asArray<TrRow>(tr.result));

    const st = await callTool("get_kubernetes_resource", {
      resource_type: "pipelinerun",
      name,
      namespace: activeNs,
      output_format: "detailed",
      ...srcArg,
    });
    if (!st.error) setStatusDetail(st.result);

    const lg = await callTool("get_pipelinerun_logs", {
      namespace: activeNs,
      pipelinerun_name: name,
      ...srcArg,
    });
    if (!lg.error) setLogs(lg.result);
    else setLogs({ error: lg.error, note: "Live logs only; KubeArchive unavailable for archived runs." });
  };

  const runRca = async () => {
    if (!selectedPr) return;
    setRcaLoading(true);
    try {
      const rcaNs = selectedPrNamespace ?? (allProjects ? "" : namespace);
      const mode = namespaceToolMode(rcaNs || namespace, "analyze_failed_pipeline");
      if (!mode.ok || !mode.namespace) {
        setRca({ error: !mode.ok ? mode.message : "Select a PipelineRun with a namespace." });
        return;
      }
      const res = await callTool("analyze_failed_pipeline", {
        namespace: mode.namespace,
        pipeline_run: selectedPr,
        ...srcArg,
      });
      setRca(res.error ? { error: res.error } : res.result);
    } finally {
      setRcaLoading(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Pipeline Investigation</h1>
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Scope <span className="font-mono">{projectDisplayLabel(namespace)}</span>
            {kubearchiveStatus === "unknown" ? (
              <span> · KubeArchive: select a cluster to check</span>
            ) : kubearchiveStatus === "disabled" ? (
              <span> · KubeArchive unavailable — live resources and logs only</span>
            ) : (
              <span> · KubeArchive enabled</span>
            )}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadPipelineRuns()}>
          <RefreshCw className="mr-1 h-4 w-4" /> Refresh runs
        </Button>
      </div>

      <InvestigationGuideCard guide={guide} />

      <InvestigationOnboarding>
      {error ? (
        <div className="rounded-md border border-[var(--color-destructive)] px-3 py-2 text-sm">{error}</div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {(["all", "running", "succeeded", "failed"] as const).map((f) => (
          <Button
            key={f}
            size="sm"
            variant={filter === f ? "default" : "outline"}
            onClick={() => setFilter(f)}
          >
            {f}
          </Button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-3">
        <Card className="flex min-h-0 flex-col overflow-hidden xl:col-span-1">
          <CardHeader className="py-3">
            <CardTitle className="text-sm">PipelineRuns ({filtered.length})</CardTitle>
          </CardHeader>
          <div className="min-h-0 flex-1 overflow-auto px-4 pb-4">
            <ResourceTable<PrRow>
              loading={loading}
              rows={filtered}
              rowKey={(r) => r.name ?? ""}
              selectedKey={selectedPr ?? undefined}
              onSelect={(r) =>
                r.name && void selectPipelineRun(r.name, r.namespace ?? (allProjects ? undefined : namespace))
              }
              columns={[
                { key: "n", header: "Name", render: (r) => <span className="font-mono text-xs">{r.name}</span> },
                ...(allProjects
                  ? [
                      {
                        key: "ns",
                        header: "Namespace",
                        render: (r: PrRow) => r.namespace ?? "—",
                      },
                    ]
                  : []),
                { key: "s", header: "Status", render: (r) => r.status ?? "—" },
                { key: "d", header: "Duration", render: (r) => r.duration ?? "—" },
              ]}
            />
          </div>
        </Card>

        <div className="flex min-h-0 flex-col gap-4 xl:col-span-2">
          <SplitPanel
            title={selectedPr ? `TaskRuns · ${selectedPr}` : "TaskRuns"}
            structured={
              selectedPr ? (
                <ResourceTable<TrRow>
                  rows={taskRuns}
                  rowKey={(r) => r.name ?? ""}
                  columns={[
                    { key: "n", header: "TaskRun", render: (r) => r.name ?? "—" },
                    { key: "t", header: "Task", render: (r) => r.task ?? "—" },
                    {
                      key: "s",
                      header: "Status",
                      render: (r) => (
                        <span
                          className={
                            pipelineStatusBucket(r.status) === "failed"
                              ? "font-medium text-red-700 dark:text-red-400"
                              : undefined
                          }
                        >
                          {r.status ?? "—"}
                        </span>
                      ),
                    },
                    { key: "d", header: "Duration", render: (r) => r.duration ?? "—" },
                  ]}
                  emptyMessage="No TaskRuns for this PipelineRun"
                />
              ) : (
                <p className="text-sm text-[var(--color-muted-foreground)]">Select a PipelineRun</p>
              )
            }
            raw={taskRuns}
          />

          <div className="grid gap-4 md:grid-cols-2">
            <SplitPanel
              title="Status"
              structured={
                <PipelineStatusPanel
                  statusDetail={statusDetail}
                  taskSummary={taskSummary}
                  pipelineRunName={selectedPr}
                />
              }
              raw={statusDetail}
            />
            <SplitPanel
              title="Logs"
              structured={<PipelineLogsPanel logs={logs} />}
              raw={logs}
            />
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between py-3">
              <div>
                <CardTitle className="text-sm">Root cause analysis</CardTitle>
                <CardDescription>analyze_failed_pipeline (read-only)</CardDescription>
              </div>
              <Button size="sm" disabled={!selectedPr || rcaLoading} onClick={() => void runRca()}>
                {rcaLoading ? "Running…" : "Run RCA"}
              </Button>
            </CardHeader>
            <div className="px-4 pb-4">
              <SplitPanel
                title="Investigation report"
                structured={
                  rca ? (
                    <RcaInvestigationReport data={rca} />
                  ) : (
                    <p className="text-sm text-[var(--color-muted-foreground)]">
                      Select a failed PipelineRun and run RCA. Output is parsed from Pharos{" "}
                      <code className="text-xs">analyze_failed_pipeline</code> only.
                    </p>
                  )
                }
                raw={rca}
              />
            </div>
          </Card>
        </div>
      </div>
      </InvestigationOnboarding>
    </div>
  );
}
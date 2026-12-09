import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { InvestigationGuideCard } from "@/components/investigation-guide";
import { InvestigationOnboarding } from "@/components/investigation-onboarding";
import { StructuredMcpResult } from "@/components/structured-mcp-result";
import { ResourceTable } from "@/components/resource-table";
import { SplitPanel } from "@/components/split-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCluster } from "@/context/cluster-context";
import { callTool } from "@/lib/api";
import { mcpSourceArg } from "@/lib/mcp-source";
import { asArray, hasErrorRow } from "@/lib/mcp-result";
import { getGuide } from "@/lib/investigation-guides";
import {
  flattenRecentPipelineRuns,
  isAllProjects,
  namespaceToolMode,
  projectDisplayLabel,
  resourcesFromLabelSearch,
} from "@/lib/namespace-scope";

type Tab = "pods" | "deployments" | "pipelineruns" | "taskruns" | "events";

type PodRow = {
  name?: string;
  namespace?: string;
  status?: string;
  phase?: string;
  node?: string;
  error?: string;
};
type PrRow = {
  name?: string;
  namespace?: string;
  status?: string;
  pipeline?: string;
  started_at?: string;
  duration?: string;
  error?: string;
};
type TrRow = { name?: string; status?: string; pipeline_run?: string; task?: string; error?: string };
type DepRow = { name?: string; namespace?: string; status?: string; error?: string };

export function ExplorerPage() {
  const { clusterInvestigationReady, selectedClusterId, routingSource, namespace, status } =
    useCluster();
  const [tab, setTab] = useState<Tab>("pods");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<unknown[]>([]);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [detail, setDetail] = useState<unknown>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const srcArg = useMemo(
    () => mcpSourceArg(selectedClusterId, routingSource),
    [selectedClusterId, routingSource],
  );

  const allProjects = isAllProjects(namespace);

  const load = useCallback(async () => {
    if (!clusterInvestigationReady) return;
    setLoading(true);
    setError(null);
    setRows([]);
    setSelectedName(null);
    setDetail(null);
    try {
      let tool = "list_pods_in_namespace";
      let args: Record<string, unknown> = { namespace, limit: 200, ...srcArg };

      if (tab === "pods") {
        if (allProjects) {
          tool = "search_resources_by_labels";
          args = {
            resource_types: ["pods"],
            label_selectors: [],
            limit_per_type: 100,
            ...srcArg,
          };
        }
      } else if (tab === "pipelineruns") {
        if (allProjects) {
          tool = "list_recent_pipeline_runs";
          args = { limit: 100, ...srcArg };
        } else {
          tool = "list_pipelineruns";
          args = { namespace, limit: 200, ...srcArg };
        }
      } else if (tab === "taskruns") {
        const mode = namespaceToolMode(namespace, "list_taskruns");
        if (!mode.ok) {
          setError(mode.message);
          return;
        }
        tool = "list_taskruns";
        args = { namespace: mode.namespace, ...srcArg };
      } else if (tab === "deployments") {
        tool = "search_resources_by_labels";
        args = {
          resource_types: ["deployments"],
          label_selectors: [{ key: "app", operator: "exists" }],
          limit_per_type: 100,
          ...srcArg,
        };
        if (!allProjects) args.namespaces = [namespace];
      } else if (tab === "events") {
        const mode = namespaceToolMode(namespace, "smart_get_namespace_events");
        if (!mode.ok) {
          setError(mode.message);
          return;
        }
        tool = "smart_get_namespace_events";
        args = { namespace: mode.namespace, last_n_events: 50, ...srcArg };
      } else if (allProjects) {
        const mode = namespaceToolMode(namespace, tool);
        if (!mode.ok) {
          setError(mode.message);
          return;
        }
      }

      const res = await callTool(tool, args);
      if (res.error) {
        setError(res.error);
        return;
      }
      let data = res.result;

      if (tab === "pipelineruns" && allProjects) {
        setRows(flattenRecentPipelineRuns(data));
        return;
      }
      if (tab === "pods" && allProjects) {
        setRows(resourcesFromLabelSearch(data, "pods"));
        return;
      }
      if (tab === "deployments") {
        const list = resourcesFromLabelSearch(data, "deployments");
        setRows(list.length ? list : asArray(data));
        return;
      }
      if (tab === "events") {
        setRows([data]);
        return;
      }
      const list = asArray(data);
      if (hasErrorRow(list)) {
        const errRow = list.find((r) => r && typeof r === "object" && "error" in r) as {
          error?: string;
        };
        setError(String(errRow?.error ?? "Tool returned error"));
      }
      setRows(list);
    } finally {
      setLoading(false);
    }
  }, [allProjects, clusterInvestigationReady, namespace, tab, srcArg]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadDetail = async (name: string, resourceType: string, resourceNamespace?: string) => {
    const ns = resourceNamespace ?? (allProjects ? "" : namespace);
    if (!ns) {
      setDetail({
        error: "Pick a specific project in the top bar to inspect resources without a namespace column.",
      });
      return;
    }
    const mode = namespaceToolMode(ns, "get_kubernetes_resource");
    if (!mode.ok) {
      setDetail({ error: mode.message });
      return;
    }
    if (!mode.namespace) {
      setDetail({ error: "Missing namespace for resource." });
      return;
    }
    setSelectedName(name);
    setDetailLoading(true);
    setDetail(null);
    try {
      const res = await callTool("get_kubernetes_resource", {
        resource_type: resourceType,
        name,
        namespace: mode.namespace,
        output_format: "detailed",
        ...srcArg,
      });
      setDetail(res.error ? { error: res.error } : res.result);
    } finally {
      setDetailLoading(false);
    }
  };

  const sourcesMeta = status?.mcp.sources as { profile?: string; sources?: unknown[] } | undefined;

  const table = (() => {
    if (tab === "pods") {
      return (
        <ResourceTable<PodRow>
          loading={loading}
          rows={rows as PodRow[]}
          rowKey={(r) => r.name ?? String(Math.random())}
          selectedKey={selectedName ?? undefined}
          onSelect={(r) =>
            r.name && void loadDetail(r.name, "pod", r.namespace ?? (allProjects ? undefined : namespace))
          }
          columns={[
            { key: "n", header: "Name", render: (r) => r.name ?? "—" },
            ...(allProjects
              ? [{ key: "ns", header: "Namespace", render: (r: PodRow) => r.namespace ?? "—" }]
              : []),
            { key: "s", header: "Status", render: (r) => r.status ?? r.phase ?? "—" },
            { key: "node", header: "Node", render: (r) => r.node ?? "—" },
          ]}
        />
      );
    }
    if (tab === "deployments") {
      return (
        <ResourceTable<DepRow>
          loading={loading}
          rows={rows as DepRow[]}
          rowKey={(r) => r.name ?? String(Math.random())}
          selectedKey={selectedName ?? undefined}
          onSelect={(r) =>
            r.name &&
            void loadDetail(r.name, "deployment", r.namespace ?? (allProjects ? undefined : namespace))
          }
          columns={[
            { key: "n", header: "Name", render: (r) => r.name ?? "—" },
            { key: "ns", header: "Namespace", render: (r) => r.namespace ?? namespace },
            { key: "s", header: "Status", render: (r) => r.status ?? "—" },
          ]}
          emptyMessage="No deployments with label app=*. Try Pods or adjust search in Playground."
        />
      );
    }
    if (tab === "pipelineruns") {
      return (
        <ResourceTable<PrRow>
          loading={loading}
          rows={rows as PrRow[]}
          rowKey={(r) => r.name ?? String(Math.random())}
          selectedKey={selectedName ?? undefined}
          onSelect={(r) =>
            r.name &&
            void loadDetail(r.name, "pipelinerun", r.namespace ?? (allProjects ? undefined : namespace))
          }
          columns={[
            { key: "n", header: "Name", render: (r) => r.name ?? "—" },
            ...(allProjects
              ? [{ key: "ns", header: "Namespace", render: (r: PrRow) => r.namespace ?? "—" }]
              : []),
            { key: "p", header: "Pipeline", render: (r) => r.pipeline ?? "—" },
            { key: "s", header: "Status", render: (r) => r.status ?? "—" },
            { key: "d", header: "Duration", render: (r) => r.duration ?? "—" },
          ]}
        />
      );
    }
    if (tab === "taskruns") {
      return (
        <ResourceTable<TrRow>
          loading={loading}
          rows={rows as TrRow[]}
          rowKey={(r) => r.name ?? String(Math.random())}
          selectedKey={selectedName ?? undefined}
          onSelect={(r) => r.name && void loadDetail(r.name, "taskrun")}
          columns={[
            { key: "n", header: "Name", render: (r) => r.name ?? "—" },
            { key: "pr", header: "PipelineRun", render: (r) => r.pipeline_run ?? "—" },
            { key: "t", header: "Task", render: (r) => r.task ?? "—" },
            { key: "s", header: "Status", render: (r) => r.status ?? "—" },
          ]}
        />
      );
    }
    return (
      <div className="min-h-[200px]">
        {loading ? (
          "Loading…"
        ) : (
          <StructuredMcpResult value={rows[0] ?? { message: "No events" }} />
        )}
      </div>
    );
  })();

  const guide = getGuide("explorer");

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Resource Explorer</h1>
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Profile {sourcesMeta?.profile ?? "—"} · live data via Pharos MCP
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={!clusterInvestigationReady}>
          <RefreshCw className="mr-1 h-4 w-4" /> Refresh
        </Button>
      </div>

      <InvestigationGuideCard guide={guide} />

      <InvestigationOnboarding>
      {error ? (
        <div className="rounded-md border border-[var(--color-destructive)] bg-red-500/5 px-3 py-2 text-sm">
          {error}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["pods", "Pods"],
            ["deployments", "Deployments"],
            ["pipelineruns", "PipelineRuns"],
            ["taskruns", "TaskRuns"],
            ["events", "Events"],
          ] as const
        ).map(([id, label]) => (
          <Button
            key={id}
            variant={tab === id ? "default" : "outline"}
            size="sm"
            onClick={() => setTab(id)}
          >
            {label}
          </Button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-2">
        <Card className="min-h-[320px] overflow-hidden">
          <CardHeader className="py-3">
            <CardTitle className="text-sm">{projectDisplayLabel(namespace)}</CardTitle>
          </CardHeader>
          <CardContent className="overflow-auto">{table}</CardContent>
        </Card>
        <SplitPanel
          title={selectedName ? `Inspect: ${selectedName}` : "Resource detail"}
          structured={
            detailLoading ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">Loading…</p>
            ) : detail ? (
              typeof detail === "string" ? (
                <pre className="whitespace-pre-wrap text-xs">{detail}</pre>
              ) : (
                <StructuredMcpResult value={detail} />
              )
            ) : (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                Select a row to fetch get_kubernetes_resource.
              </p>
            )
          }
          raw={detail}
        />
      </div>
      </InvestigationOnboarding>
    </div>
  );
}
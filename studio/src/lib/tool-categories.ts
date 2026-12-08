import type { McpTool } from "@/lib/api";

export type ToolCategory = {
  id: string;
  label: string;
  description: string;
};

export const TOOL_CATEGORIES: ToolCategory[] = [
  { id: "k8s", label: "Kubernetes & OpenShift", description: "Resources, namespaces, constraints" },
  { id: "pipeline", label: "Pipeline Intelligence", description: "Tekton PipelineRuns and TaskRuns" },
  { id: "logs", label: "Log Analysis", description: "Summarize, stream, and search logs" },
  { id: "rca", label: "Root Cause Analysis", description: "Failed pipelines and triage reports" },
  { id: "events", label: "Event Intelligence", description: "Namespace and progressive event tools" },
  { id: "predict", label: "Predictive Analytics", description: "Forecasting and prediction data" },
  { id: "security", label: "Security & Certificates", description: "TLS and certificate health" },
  { id: "sources", label: "Source Management", description: "Clusters, sources, capabilities" },
  { id: "other", label: "Other", description: "Additional MCP tools" },
];

const RULES: Array<{ id: string; test: (n: string) => boolean }> = [
  {
    id: "sources",
    test: (n) =>
      [
        "list_sources",
        "connect_cluster",
        "disconnect_cluster",
        "refresh_capabilities",
        "probe_cluster_auth",
      ].includes(n),
  },
  { id: "pipeline", test: (n) => /pipeline|tekton|taskrun|pipelinerun|tracer/i.test(n) },
  { id: "logs", test: (n) => /log|etcd/i.test(n) },
  { id: "rca", test: (n) => /failed|triage|rca|analyze_failed/i.test(n) },
  { id: "events", test: (n) => /event/i.test(n) },
  { id: "predict", test: (n) => /forecast|predict|what_if|simulator|bottleneck/i.test(n) },
  { id: "security", test: (n) => /cert|tls|certificate/i.test(n) },
  {
    id: "k8s",
    test: (n) =>
      /namespace|pod|kubernetes|openshift|machine_config|operator|resource|label|topology/i.test(n),
  },
];

export function categorizeTools(tools: McpTool[]): Record<string, McpTool[]> {
  const buckets: Record<string, McpTool[]> = Object.fromEntries(
    TOOL_CATEGORIES.map((c) => [c.id, []]),
  );
  for (const t of tools) {
    const rule = RULES.find((r) => r.test(t.name));
    buckets[rule?.id ?? "other"].push(t);
  }
  for (const c of TOOL_CATEGORIES) {
    buckets[c.id].sort((a, b) => a.name.localeCompare(b.name));
  }
  return buckets;
}
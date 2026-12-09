/** Session value for cross-namespace investigations (not sent to MCP as a namespace). */
export const ALL_PROJECTS = "__all_projects__";

export function isAllProjects(namespace: string): boolean {
  return namespace === ALL_PROJECTS;
}

export function projectDisplayLabel(namespace: string): string {
  return isAllProjects(namespace) ? "All Projects" : namespace;
}

const NAMESPACE_REQUIRED_TOOLS = new Set([
  "list_pods_in_namespace",
  "list_pipelineruns",
  "list_taskruns",
  "smart_get_namespace_events",
  "get_kubernetes_resource",
  "get_pipelinerun_logs",
  "analyze_failed_pipeline",
  "conservative_namespace_overview",
  "check_resource_constraints",
  "smart_summarize_pod_logs",
  "stream_analyze_pod_logs",
  "progressive_event_analysis",
]);

const MULTI_NAMESPACE_TOOLS = new Set([
  "search_resources_by_labels",
  "list_recent_pipeline_runs",
]);

export function namespaceToolMode(
  namespace: string,
  tool: string,
): { ok: true; omitNamespace: boolean; namespace?: string } | { ok: false; message: string } {
  if (isAllProjects(namespace)) {
    if (MULTI_NAMESPACE_TOOLS.has(tool)) {
      return { ok: true, omitNamespace: true };
    }
    if (NAMESPACE_REQUIRED_TOOLS.has(tool)) {
      return {
        ok: false,
        message: `Select a specific project in the top bar — ${tool} requires one namespace.`,
      };
    }
    return {
      ok: false,
      message: `Select a specific project — ${tool} is not configured for All Projects in Studio.`,
    };
  }
  if (!namespace) {
    return { ok: false, message: "Select a project or All Projects after loading namespaces." };
  }
  return { ok: true, omitNamespace: false, namespace };
}

export function isValidProjectSelection(namespace: string, namespaces: string[]): boolean {
  if (!namespace) return false;
  if (isAllProjects(namespace)) return namespaces.length > 0;
  return namespaces.includes(namespace);
}

export function flattenRecentPipelineRuns(data: unknown): Array<Record<string, unknown>> {
  if (!data || typeof data !== "object" || "error" in (data as object)) return [];
  const rows: Array<Record<string, unknown>> = [];
  for (const [ns, runs] of Object.entries(data as Record<string, unknown>)) {
    if (!Array.isArray(runs)) continue;
    for (const r of runs) {
      if (r && typeof r === "object") {
        rows.push({ ...(r as object), namespace: (r as { namespace?: string }).namespace ?? ns });
      }
    }
  }
  rows.sort((a, b) =>
    String(b.start_time ?? "").localeCompare(String(a.start_time ?? "")),
  );
  return rows;
}

export function resourcesFromLabelSearch(data: unknown, resourceType: string): unknown[] {
  if (!data || typeof data !== "object") return [];
  const d = data as Record<string, unknown>;
  if (Array.isArray(d.results)) return d.results;
  if (Array.isArray(d.all_resources)) return d.all_resources;
  const keyed = d[resourceType];
  if (Array.isArray(keyed)) return keyed;
  const keyed2 = d[`${resourceType}s`];
  if (Array.isArray(keyed2)) return keyed2;
  return [];
}

export function filterOptions<T extends { label: string; value: string; description?: string }>(
  options: T[],
  query: string,
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return options;
  return options.filter(
    (o) =>
      o.label.toLowerCase().includes(q) ||
      o.value.toLowerCase().includes(q) ||
      (o.description?.toLowerCase().includes(q) ?? false),
  );
}
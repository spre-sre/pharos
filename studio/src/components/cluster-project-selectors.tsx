import { useMemo } from "react";
import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { SearchableCombobox, type ComboboxOption } from "@/components/searchable-combobox";
import { useCluster } from "@/context/cluster-context";
import {
  ALL_PROJECTS,
  isAllProjects,
  projectDisplayLabel,
} from "@/lib/namespace-scope";

export function ClusterSelector({ className }: { className?: string }) {
  const { mcpReady, authenticatedClusters, selectedClusterId, selectCluster } = useCluster();

  const options: ComboboxOption[] = useMemo(
    () =>
      authenticatedClusters.map((c) => ({
        value: c.id,
        label: c.displayName + (c.studioManaged ? " (Studio)" : ""),
        description: `${c.server}${c.contextCount > 1 ? ` · ${c.contextCount} contexts` : ""} · authenticated`,
      })),
    [authenticatedClusters],
  );

  return (
    <SearchableCombobox
      className={className}
      triggerClassName="max-w-[18rem]"
      value={selectedClusterId ?? ""}
      onValueChange={(id) => {
        if (id) selectCluster(id);
      }}
      options={options}
      placeholder="Select cluster…"
      searchPlaceholder="Search clusters…"
      disabled={!mcpReady || options.length === 0}
      emptyMessage={
        mcpReady ? "No authenticated clusters — connect one first" : "MCP not ready"
      }
      footer={
        options.length > 0 ? `${options.length} authenticated cluster(s)` : undefined
      }
    />
  );
}

export function ProjectSelector({ className }: { className?: string }) {
  const {
    clusterAuthenticated,
    namespace,
    setNamespace,
    namespaces,
    namespacesLoading,
    namespacesError,
    loadNamespaces,
  } = useCluster();

  const options: ComboboxOption[] = useMemo(() => {
    const sorted = [...namespaces].sort((a, b) => a.localeCompare(b));
    return [
      {
        value: ALL_PROJECTS,
        label: "All Projects",
        description: "Cross-namespace tools only where Pharos supports it",
      },
      ...sorted.map((ns) => ({ value: ns, label: ns })),
    ];
  }, [namespaces]);

  const displayValue = namespace || ALL_PROJECTS;

  return (
    <div className={cn("flex min-w-0 flex-1 items-center gap-1", className)}>
      <SearchableCombobox
        className="min-w-0 flex-1"
        value={isAllProjects(displayValue) || !displayValue ? ALL_PROJECTS : displayValue}
        onValueChange={setNamespace}
        options={options}
        placeholder="Select project…"
        searchPlaceholder="Search projects & namespaces…"
        disabled={!clusterAuthenticated || namespacesLoading}
        loading={namespacesLoading}
        error={namespacesError}
        emptyMessage="No projects loaded"
        footer={
          namespaces.length > 0
            ? `${namespaces.length} accessible · selected: ${projectDisplayLabel(
                isAllProjects(displayValue) ? ALL_PROJECTS : displayValue,
              )}`
            : undefined
        }
      />
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8 shrink-0"
        onClick={() => void loadNamespaces()}
        title="Reload projects from cluster API"
        disabled={!clusterAuthenticated}
      >
        <RefreshCw className="h-4 w-4" />
      </Button>
    </div>
  );
}
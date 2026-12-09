import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { TOOL_CATEGORIES, categorizeTools } from "@/lib/tool-categories";
import { InvestigationGuideCard } from "@/components/investigation-guide";
import { StructuredMcpResult } from "@/components/structured-mcp-result";
import { JsonView } from "@/components/json-view";
import { SplitPanel } from "@/components/split-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCluster } from "@/context/cluster-context";
import { callTool, fetchTools, type McpTool } from "@/lib/api";
import { appendHistory } from "@/lib/execution-history";
import { getGuide } from "@/lib/investigation-guides";
import { isAllProjects } from "@/lib/namespace-scope";

export function PlaygroundPage() {
  const { selectedClusterId, routingSource, namespace } = useCluster();
  const [searchParams] = useSearchParams();
  const initialCategory = searchParams.get("category") ?? "pipeline";
  const [tools, setTools] = useState<McpTool[]>([]);
  const [category, setCategory] = useState(initialCategory);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState("");
  const [argsJson, setArgsJson] = useState("{}");
  const [injectContext, setInjectContext] = useState(true);
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<unknown>(null);
  const [err, setErr] = useState<string | null>(null);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const list = await fetchTools();
      setTools(list);
      if (!selected && list[0]) setSelected(list[0].name);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
    }
  }, [selected]);

  useEffect(() => {
    void load();
  }, [load]);

  const byCategory = useMemo(() => categorizeTools(tools), [tools]);

  const filtered = useMemo(() => {
    const pool = byCategory[category] ?? tools;
    const q = filter.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        (t.description ?? "").toLowerCase().includes(q),
    );
  }, [tools, filter, category, byCategory]);

  const active = tools.find((t) => t.name === selected);

  const run = async () => {
    setRunning(true);
    setErr(null);
    setOutput(null);
    setDurationMs(null);
    let parsed: Record<string, unknown> = {};
    try {
      parsed = argsJson.trim() ? (JSON.parse(argsJson) as Record<string, unknown>) : {};
    } catch {
      setErr("Arguments must be valid JSON");
      setRunning(false);
      return;
    }
    if (injectContext) {
      if (selectedClusterId && routingSource && parsed.source === undefined) {
        parsed.source = routingSource;
      }
      if (namespace && !isAllProjects(namespace) && parsed.namespace === undefined) {
        parsed.namespace = namespace;
      }
    }

    const res = await callTool(selected, parsed);
    setDurationMs(res.durationMs);
    const meta = {
      tool: selected,
      source: parsed.source ?? "",
      namespace: parsed.namespace ?? "",
      durationMs: res.durationMs,
      ok: res.ok,
    };
    if (res.error) {
      setErr(res.error);
      appendHistory({
        toolName: selected,
        arguments: parsed,
        error: res.error,
        durationMs: res.durationMs,
      });
      setOutput({ ...meta, error: res.error });
    } else {
      setOutput({ ...meta, result: res.result });
      appendHistory({
        toolName: selected,
        arguments: parsed,
        result: res.result,
        durationMs: res.durationMs,
      });
    }
    setRunning(false);
  };

  const guide = getGuide("playground");
  const displayResult =
    output && typeof output === "object" && output !== null && "result" in output
      ? (output as { result?: unknown }).result
      : output;

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-4">
      <InvestigationGuideCard guide={guide} />
    <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
      <Card className="flex w-full shrink-0 flex-col lg:w-80">
        <CardHeader>
          <CardTitle>Tools</CardTitle>
          <CardDescription>{tools.length} registered</CardDescription>
        </CardHeader>
        <CardContent className="flex min-h-0 flex-1 flex-col gap-2">
          <select
            className="rounded-md border border-[var(--color-border)] bg-transparent px-2 py-1 text-xs"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {TOOL_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} ({(byCategory[c.id] ?? []).length})
              </option>
            ))}
          </select>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            {TOOL_CATEGORIES.find((c) => c.id === category)?.description}
          </p>
          <input
            className="rounded-md border border-[var(--color-border)] bg-transparent px-2 py-1 text-sm"
            placeholder="Filter…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <div className="min-h-[200px] flex-1 overflow-auto rounded-md border border-[var(--color-border)]">
            {filtered.map((t) => (
              <button
                key={t.name}
                type="button"
                className={`block w-full border-b border-[var(--color-border)] px-2 py-2 text-left text-xs last:border-0 hover:bg-[var(--color-accent)] ${
                  selected === t.name ? "bg-[var(--color-accent)] font-semibold" : ""
                }`}
                onClick={() => {
                  setSelected(t.name);
                  setArgsJson("{}");
                }}
              >
                {t.name}
              </button>
            ))}
          </div>
          {loadError ? <p className="text-xs text-[var(--color-destructive)]">{loadError}</p> : null}
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Refresh tools
          </Button>
        </CardContent>
      </Card>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>{selected || "Select a tool"}</CardTitle>
            {active?.description ? <CardDescription>{active.description}</CardDescription> : null}
          </CardHeader>
          <CardContent className="space-y-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={injectContext}
                onChange={(e) => setInjectContext(e.target.checked)}
              />
              Inject Pharos source ({routingSource || "default"})
              {namespace && !isAllProjects(namespace)
                ? ` and namespace (${namespace})`
                : " — namespace omitted when All Projects is selected"}{" "}
              when omitted
            </label>
            {active?.inputSchema ? (
              <details className="text-xs">
                <summary className="cursor-pointer font-medium">Input schema</summary>
                <JsonView value={active.inputSchema} />
              </details>
            ) : null}
            <textarea
              className="min-h-[140px] w-full rounded-md border border-[var(--color-border)] bg-transparent p-2 font-mono text-xs"
              value={argsJson}
              onChange={(e) => setArgsJson(e.target.value)}
              spellCheck={false}
            />
            <Button onClick={() => void run()} disabled={!selected || running}>
              {running ? "Executing…" : "Execute tools/call"}
            </Button>
          </CardContent>
        </Card>

        <SplitPanel
          title={`Response${durationMs != null ? ` · ${durationMs} ms` : ""}`}
          structured={
            err ? (
              <p className="text-sm text-[var(--color-destructive)]">{err}</p>
            ) : output ? (
              <StructuredMcpResult value={displayResult ?? output} />
            ) : (
              <p className="text-sm text-[var(--color-muted-foreground)]">No execution yet</p>
            )
          }
          raw={output}
        />
      </div>
    </div>
    </div>
  );
}
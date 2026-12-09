import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { InvestigationGuideCard } from "@/components/investigation-guide";
import { InvestigationOnboarding } from "@/components/investigation-onboarding";
import { StructuredMcpResult } from "@/components/structured-mcp-result";
import { SplitPanel } from "@/components/split-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCluster } from "@/context/cluster-context";
import { callTool } from "@/lib/api";
import { appendHistory } from "@/lib/execution-history";
import { getGuide } from "@/lib/investigation-guides";
import { mcpSourceArg } from "@/lib/mcp-source";
import { namespaceToolMode, projectDisplayLabel } from "@/lib/namespace-scope";

type Props = { guideId: string };

export function GuidedInvestigationPage({ guideId }: Props) {
  const guide = getGuide(guideId);
  const { clusterInvestigationReady, selectedClusterId, routingSource, namespace } = useCluster();
  const [running, setRunning] = useState<string | null>(null);
  const [result, setResult] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [extraArgs, setExtraArgs] = useState("{}");

  const srcArg = useMemo(
    () => mcpSourceArg(selectedClusterId, routingSource),
    [selectedClusterId, routingSource],
  );

  const runWorkflow = useCallback(
    async (tool: string, baseArgs?: Record<string, unknown>) => {
      setRunning(tool);
      setError(null);
      setResult(null);
      let parsed: Record<string, unknown> = {};
      try {
        parsed = extraArgs.trim() ? (JSON.parse(extraArgs) as Record<string, unknown>) : {};
      } catch {
        setError("Additional arguments must be valid JSON");
        setRunning(null);
        return;
      }
      const nsMode = namespaceToolMode(namespace, tool);
      if (!nsMode.ok) {
        setError(nsMode.message);
        setRunning(null);
        return;
      }
      const args: Record<string, unknown> = {
        ...baseArgs,
        ...parsed,
        ...srcArg,
      };
      if (!nsMode.omitNamespace && nsMode.namespace) {
        args.namespace = nsMode.namespace;
      }
      const res = await callTool(tool, args);
      setDurationMs(res.durationMs);
      if (res.error) {
        setError(res.error);
        appendHistory({ toolName: tool, arguments: args, error: res.error, durationMs: res.durationMs });
      } else {
        setResult(res.result);
        appendHistory({
          toolName: tool,
          arguments: args,
          result: res.result,
          durationMs: res.durationMs,
        });
      }
      setRunning(null);
    },
    [extraArgs, namespace, srcArg],
  );

  useEffect(() => {
    setResult(null);
    setError(null);
  }, [namespace, selectedClusterId]);

  const workflows = guide.workflows ?? [];

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <InvestigationGuideCard guide={guide} />

      <InvestigationOnboarding>
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Guided actions</CardTitle>
              <CardDescription>
                Scope <span className="font-mono">{projectDisplayLabel(namespace)}</span> · runs read-only Pharos tools with
                your cluster <code className="text-xs">source</code> injected.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {workflows.map((w) => (
                  <Button
                    key={w.tool}
                    size="sm"
                    variant="outline"
                    disabled={!clusterInvestigationReady || running !== null}
                    onClick={() => void runWorkflow(w.tool, w.args)}
                    title={w.hint}
                  >
                    {running === w.tool ? "Running…" : w.label}
                  </Button>
                ))}
              </div>
              {workflows.length === 0 ? (
                <p className="text-sm text-[var(--color-muted-foreground)]">
                  No presets for this area — use{" "}
                  <Link className="underline" to="/playground">
                    MCP Playground
                  </Link>{" "}
                  with the tool list from the guide.
                </p>
              ) : null}
              <label className="block text-xs text-[var(--color-muted-foreground)]">
                Optional extra JSON merged into arguments (e.g. pod_name, pipelinerun_name)
                <textarea
                  className="mt-1 min-h-[72px] w-full rounded border border-[var(--color-border)] bg-transparent p-2 font-mono text-xs"
                  value={extraArgs}
                  onChange={(e) => setExtraArgs(e.target.value)}
                  spellCheck={false}
                />
              </label>
            </CardContent>
          </Card>

          <SplitPanel
            title={`Results${durationMs != null ? ` · ${durationMs} ms` : ""}`}
            structured={
              error ? (
                <p className="text-sm text-[var(--color-destructive)]">{error}</p>
              ) : result !== null ? (
                <StructuredMcpResult value={result} />
              ) : (
                <p className="text-sm text-[var(--color-muted-foreground)]">
                  Choose an action above. Results are shown as returned by Pharos — no fabricated
                  metrics.
                </p>
              )
            }
            raw={result}
          />

          <p className="text-xs text-[var(--color-muted-foreground)]">
            Need full schema control?{" "}
            <Link className="underline" to={`/playground?category=${guideId === "logs" ? "logs" : guideId === "events" ? "events" : guideId === "certificates" ? "security" : guideId === "predict" ? "predict" : "k8s"}`}>
              Open MCP Playground
            </Link>{" "}
            · Reproduce requests from{" "}
            <Link className="underline" to="/history">
              Execution History
            </Link>
          </p>
        </>
      </InvestigationOnboarding>
    </div>
  );
}